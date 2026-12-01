export const busColour='#CE0F23';
export type BusRoute={id:string;name:string;bounds:[number,number,number,number]};
export function validateBusIndex(routes:BusRoute[]){
 if(!Array.isArray(routes)||!routes.length||routes.some(r=>!r.id.startsWith('bus:')||!r.name||r.bounds.length!==4||!r.bounds.every(Number.isFinite)))throw Error('Invalid bus catalogue');
 return routes;
}
