import earcut from 'earcut';
import * as maplibregl from 'maplibre-gl';
import type {PostcodeData} from './postcodes';

const origin=maplibregl.MercatorCoordinate.fromLngLat([-.1276,51.5072]);
const period=16;
type DrawRange={id:string;colour:[number,number,number];first:number;count:number};

export function buildPostcodeMesh(data:PostcodeData,colours:Record<string,string>){
 const vertices:number[]=[];
 const ranges:DrawRange[]=[];
 for(const feature of data.features){
  const first=vertices.length/2;
  const polygons=feature.geometry.type==='Polygon'?[feature.geometry.coordinates]:feature.geometry.coordinates;
  for(const polygon of polygons){
   const flat:number[]=[],holes:number[]=[];
   for(let ringIndex=0;ringIndex<polygon.length;ringIndex++){
    if(ringIndex)holes.push(flat.length/2);
    for(const point of polygon[ringIndex].slice(0,-1)){
     const position=maplibregl.MercatorCoordinate.fromLngLat(point as [number,number]);
     flat.push(position.x-origin.x,position.y-origin.y);
    }
   }
   for(const index of earcut(flat,holes,2))vertices.push(flat[index*2],flat[index*2+1]);
  }
  const hex=colours[feature.properties.area];
  ranges.push({id:feature.properties.id,colour:[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255) as [number,number,number],first,count:vertices.length/2-first});
 }
 return {vertices:new Float32Array(vertices),ranges};
}

function compile(gl:WebGL2RenderingContext,type:number,source:string){
 const shader=gl.createShader(type);
 if(!shader)throw Error('Unable to create postcode shader');
 gl.shaderSource(shader,source);gl.compileShader(shader);
 if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader)??'Unable to compile postcode shader');
 return shader;
}

export class PostcodePatternLayer implements maplibregl.CustomLayerInterface{
 id='postcode-pattern';
 type='custom' as const;
 renderingMode='2d' as const;
 private map?:maplibregl.Map;
 private program?:WebGLProgram;
 private buffer?:WebGLBuffer;
 private vao?:WebGLVertexArrayObject;
 private selected=new Set<string>();
 private phase=0;
 private previous?:{center:maplibregl.LngLat;zoom:number};
 private readonly mesh;

 constructor(data:PostcodeData,colours:Record<string,string>){this.mesh=buildPostcodeMesh(data,colours);}

 setSelected(ids:string[]){this.selected=new Set(ids);this.map?.triggerRepaint();}

 private onMove=()=>{
  if(!this.map||!this.previous)return;
  const center=this.map.getCenter(),zoom=this.map.getZoom();
  if(Math.abs(zoom-this.previous.zoom)<1e-7){
   const oldPosition=this.map.project(this.previous.center);
   const dx=oldPosition.x-this.map.getCanvas().clientWidth/2;
   const dy=oldPosition.y-this.map.getCanvas().clientHeight/2;
   this.phase=((this.phase-dx-dy)%period+period)%period;
  }
  this.previous={center,zoom};
 };

 onAdd(map:maplibregl.Map,gl:WebGL2RenderingContext){
  this.map=map;
  this.previous={center:map.getCenter(),zoom:map.getZoom()};
  map.on('move',this.onMove);
  const vertex=compile(gl,gl.VERTEX_SHADER,`#version 300 es
in vec2 a_pos;
uniform mat4 u_matrix;
void main(){gl_Position=u_matrix*vec4(a_pos,0.0,1.0);}`);
  const fragment=compile(gl,gl.FRAGMENT_SHADER,`#version 300 es
precision highp float;
uniform vec3 u_colour;
uniform float u_pixel_ratio;
uniform float u_phase;
out vec4 out_colour;
void main(){
 float stripe=mod((gl_FragCoord.x-gl_FragCoord.y)/u_pixel_ratio+u_phase,16.0);
 if(stripe<8.0)discard;
 float alpha=64.0/255.0;
 out_colour=vec4(u_colour*alpha,alpha);
}`);
  const program=gl.createProgram();if(!program)throw Error('Unable to create postcode program');
  gl.attachShader(program,vertex);gl.attachShader(program,fragment);gl.linkProgram(program);
  gl.deleteShader(vertex);gl.deleteShader(fragment);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program)??'Unable to link postcode program');
  this.program=program;
  this.buffer=gl.createBuffer()??undefined;this.vao=gl.createVertexArray()??undefined;
  if(!this.buffer||!this.vao)throw Error('Unable to create postcode buffers');
  gl.bindVertexArray(this.vao);gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);
  gl.bufferData(gl.ARRAY_BUFFER,this.mesh.vertices,gl.STATIC_DRAW);
  const attribute=gl.getAttribLocation(program,'a_pos');gl.enableVertexAttribArray(attribute);gl.vertexAttribPointer(attribute,2,gl.FLOAT,false,0,0);
  gl.bindVertexArray(null);gl.bindBuffer(gl.ARRAY_BUFFER,null);
 }

 render(gl:WebGL2RenderingContext,options:maplibregl.CustomRenderMethodInput){
  if(!this.map||!this.program||!this.vao||!this.selected.size)return;
  const map=this.map,canvas=map.getCanvas(),center=maplibregl.MercatorCoordinate.fromLngLat(map.getCenter());
  const worldSize=512*2**map.getZoom();
  const scaleX=2*worldSize/canvas.clientWidth,scaleY=-2*worldSize/canvas.clientHeight;
  const matrix=new Float32Array([scaleX,0,0,0,0,scaleY,0,0,0,0,1,0,(origin.x-center.x)*scaleX,(origin.y-center.y)*scaleY,0,1]);
  const previousProgram=gl.getParameter(gl.CURRENT_PROGRAM) as WebGLProgram|null;
  const previousVao=gl.getParameter(gl.VERTEX_ARRAY_BINDING) as WebGLVertexArrayObject|null;
  const cull=gl.isEnabled(gl.CULL_FACE),depth=gl.isEnabled(gl.DEPTH_TEST),stencil=gl.isEnabled(gl.STENCIL_TEST);
  gl.disable(gl.CULL_FACE);gl.disable(gl.DEPTH_TEST);gl.disable(gl.STENCIL_TEST);
  gl.useProgram(this.program);gl.bindVertexArray(this.vao);
  gl.uniformMatrix4fv(gl.getUniformLocation(this.program,'u_matrix'),false,matrix);
  gl.uniform1f(gl.getUniformLocation(this.program,'u_pixel_ratio'),map.getPixelRatio());
  gl.uniform1f(gl.getUniformLocation(this.program,'u_phase'),this.phase+canvas.clientHeight);
  const colourLocation=gl.getUniformLocation(this.program,'u_colour');
  for(const range of this.mesh.ranges)if(this.selected.has(range.id)&&range.count){
   gl.uniform3fv(colourLocation,range.colour);
   gl.drawArrays(gl.TRIANGLES,range.first,range.count);
  }
  gl.bindVertexArray(previousVao);gl.useProgram(previousProgram);
  if(cull)gl.enable(gl.CULL_FACE);if(depth)gl.enable(gl.DEPTH_TEST);if(stencil)gl.enable(gl.STENCIL_TEST);
 }

 onRemove(map:maplibregl.Map,gl:WebGL2RenderingContext){
  map.off('move',this.onMove);
  if(this.vao)gl.deleteVertexArray(this.vao);
  if(this.buffer)gl.deleteBuffer(this.buffer);
  if(this.program)gl.deleteProgram(this.program);
  this.map=undefined;
 }
}
