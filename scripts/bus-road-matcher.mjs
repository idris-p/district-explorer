import {createReadStream} from 'node:fs';
import {createGunzip} from 'node:zlib';
import {createInterface} from 'node:readline';

const mx = 69400, my = 111200, cell = 48;
const distance = (a,b) => Math.hypot((a[0]-b[0])*mx,(a[1]-b[1])*my);
const gridKey = (x,y) => x*200000+y;
const unique = points => points.filter((p,i) => !i || p[0]!==points[i-1][0] || p[1]!==points[i-1][1]);

export class RoadGraph {
  nodes = new Map();
  grid = new Map();
  restrictions = new Map();

  way(id,forward,backward,coords) {
    let prev;
    for (const [ref,x,y] of coords) {
      let node=this.nodes.get(ref);
      if (!node) {
        node={ref,p:[x,y],out:[]};
        this.nodes.set(ref,node);
      }
      if (prev && prev!==node) {
        const len=distance(prev.p,node.p);
        if (len>0) {
          const edges=[];
          for (const [a,b,allowed] of [[prev,node,forward],[node,prev,backward]]) {
            if (!allowed) continue;
            const edge={a,b,id,len};
            edges.push(edge);
            a.out.push(edge);
          }
          const bins=new Set();
          const steps=Math.ceil(len/(cell/2));
          for (let i=0;i<=steps;i++) {
            const t=i/steps;
            bins.add(gridKey(Math.floor((prev.p[0]+(x-prev.p[0])*t)*mx/cell),Math.floor((prev.p[1]+(y-prev.p[1])*t)*my/cell)));
          }
          for (const k of bins) {
            if (!this.grid.has(k)) this.grid.set(k,[]);
            this.grid.get(k).push(...edges);
          }
        }
      }
      prev=node;
    }
  }

  restriction(rule,members) {
    const from=members.filter(m=>m[0]==='from'), to=members.filter(m=>m[0]==='to').map(m=>m[2]);
    const via=members.filter(m=>m[0]==='via');
    for (const [, ,id] of from) {
      if (!this.restrictions.has(id)) this.restrictions.set(id,[]);
      this.restrictions.get(id).push({rule,to,node:via.find(m=>m[1]==='n')?.[2],via:via.filter(m=>m[1]==='w').map(m=>m[2])});
    }
  }

  legal(history,edge,next) {
    for (let i=history.length-1;i>=0;i--) {
      for (const r of this.restrictions.get(history[i])??[]) {
        if (r.node!==undefined && r.node!==edge.b.ref) continue;
        if (r.via.length!==history.length-i-1 || !r.via.every((w,j)=>history[i+j+1]===w)) continue;
        if (r.via.length && next.id===edge.id) continue;
        let target=r.to.includes(next.id);
        if (r.rule.endsWith('u_turn') && edge.id===next.id) target=next.b===edge.a;
        if (r.rule.startsWith('only_') ? !target : target) return false;
      }
    }
    return true;
  }

  candidates(p,dx,dy) {
    const x=Math.floor(p[0]*mx/cell),y=Math.floor(p[1]*my/cell), found=new Set(), result=[];
    for(let i=x-1;i<=x+1;i++) for(let j=y-1;j<=y+1;j++) {
      for(const e of this.grid.get(gridKey(i,j))??[]) {
        if(found.has(e)) continue;
        found.add(e);
        const vx=(e.b.p[0]-e.a.p[0])*mx,vy=(e.b.p[1]-e.a.p[1])*my;
        const t=Math.max(0,Math.min(1,(((p[0]-e.a.p[0])*mx*vx)+((p[1]-e.a.p[1])*my*vy))/(e.len**2)));
        const q=[e.a.p[0]+vx*t/mx,e.a.p[1]+vy*t/my],d=distance(p,q);
        if(d>30) continue;
        const heading=(vx*dx+vy*dy)/(e.len*(Math.hypot(dx,dy)||1));
        result.push({e,t,q,score:d+5*(1-heading)});
      }
    }
    return result.sort((a,b)=>a.score-b.score).slice(0,6);
  }

  connect(a,b,span,history) {
    if(a.e===b.e && b.t>=a.t) return {points:[],length:(b.t-a.t)*a.e.len,history};
    const limit=span*1.65+25;
    const queue=[{e:a.e,length:(1-a.t)*a.e.len,points:[],history}],visited=new Set();
    while(queue.length) {
      const s=queue.pop();
      if(s.length>limit) continue;
      const key=s.e.a.ref+'/'+s.e.b.ref+'/'+s.history.join(',');
      if(visited.has(key)) continue;
      visited.add(key);
      for(const next of s.e.b.out) {
        if(!this.legal(s.history,s.e,next)) continue;
        const h=next.id===s.e.id?s.history:[...s.history,next.id].slice(-this.historyDepth);
        const points=[...s.points,s.e.b.p];
        if(next===b.e && s.length+b.t*next.len<=limit) return {points,length:s.length+b.t*next.len,history:h};
        if(next.b===s.e.a || s.length+next.len+distance(next.b.p,b.q)>limit) continue;
        queue.push({e:next,length:s.length+next.len,points,history:h});
      }
      queue.sort((u,v)=>v.length-u.length);
    }
  }
  historyDepth=1;
}

export async function loadNetwork(path) {
  const graph=new RoadGraph();
  for await(const line of createInterface({input:createReadStream(path).pipe(createGunzip()),crlfDelay:Infinity})) {
    const [type,...args]=JSON.parse(line);
    if(type==='w') graph.way(...args);
    if(type==='r') {
      graph.restriction(...args);
      graph.historyDepth=Math.max(graph.historyDepth,1+args[1].filter(m=>m[0]==='via'&&m[1]==='w').length);
    }
    if(type==='sources') graph.sources=args[0];
  }
  return graph;
}

// Each observation retains competing directed road positions until later evidence resolves them.
export function matchRun(graph,coords) {
  let states=[];
  for(let i=0;i<coords.length;i++) {
    const p=coords[i],before=coords[Math.max(0,i-1)],after=coords[Math.min(coords.length-1,i+1)];
    const options=graph.candidates(p,(after[0]-before[0])*mx,(after[1]-before[1])*my);
    options.push(null);
    if(!i) {
      states=options.map(c=>({c,cost:c?.score??36,history:c?[c.e.id]:[]}));
      continue;
    }
    const span=distance(before,p);
    states.sort((a,b)=>a.cost-b.cost);
    states=options.map(c=>{
      let best;
      for(const prev of states) {
        if(best && prev.cost+(c?.score??36)>=best.cost) break;
        const path=c && prev.c && graph.connect(prev.c,c,span,prev.history);
        const cost=prev.cost+(c?.score??36)+(path?Math.abs(path.length-span)*0.6:38);
        if(!best || cost<best.cost) best={c,cost,prev,path,history:path?.history??(c?[c.e.id]:[])};
      }
      return best;
    });
  }
  const chain=[];
  let state=states.reduce((a,b)=>a.cost<b.cost?a:b);
  while(state){chain.push(state);state=state.prev;}
  chain.reverse();
  const points=[],fallback=[];
  let total=0,unmatched=0;
  for(let i=1;i<chain.length;i++) {
    const span=distance(coords[i-1],coords[i]);
    total+=span;
    if(chain[i].path) points.push(chain[i-1].c.q,...chain[i].path.points,chain[i].c.q);
    else {
      points.push(coords[i-1],coords[i]);
      unmatched+=span;
      const last=fallback.at(-1);
      if(last?.end===i-1){last.end=i;last.metres+=span;}
      else fallback.push({start:i-1,end:i,metres:span});
    }
  }
  const coordinates=unique(points.map(p=>p.map(v=>Math.round(v*1e7)/1e7)));
  if(coordinates.length===1) coordinates.push(coordinates[0]);
  return {coordinates,total,unmatched,fallback};
}
