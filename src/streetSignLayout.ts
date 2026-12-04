/** Wrap against the maximum plate first, then trim the frame to the resulting lines. */
export function streetSignLayout(name:string,maxWidth:number,fontSize:number,measure:(text:string)=>number){
 const words=name.trim().split(/\s+/);
 let lines=[name],widest=measure(name);
 if(words.length>1&&widest>maxWidth/2){
  for(let i=1;i<words.length;i++){
   const pair=[words.slice(0,i).join(' '),words.slice(i).join(' ')];
   const span=Math.max(...pair.map(measure));
   if(span<widest){widest=span;lines=pair;}
  }
 }
 return {lines,width:Math.min(maxWidth,widest),size:fontSize*Math.min(1,maxWidth/Math.max(1,widest))};
}
