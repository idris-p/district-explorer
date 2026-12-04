export function busEndpoints(features){
 const points=new Map();
 for(const {properties:{id},geometry:{coordinates}} of features){
  for(const point of [coordinates[0],coordinates[coordinates.length-1]]){
   points.set(id+'|'+point.join(','),{type:'Feature',properties:{id},geometry:{type:'Point',coordinates:point}});
  }
 }
 return {type:'FeatureCollection',features:[...points.values()]};
}
