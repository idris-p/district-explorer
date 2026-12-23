export const busColour = '#CE0F23';
export type BusRoute = { id: string; name: string; bounds: [number, number, number, number] };
export function validateBusIndex(routes: BusRoute[]) {
  if (
    !Array.isArray(routes) ||
    !routes.length ||
    routes.some(
      (r) =>
        !r.id.startsWith('bus:') || !r.name || r.bounds.length !== 4 || !r.bounds.every(Number.isFinite),
    )
  )
    throw Error('Invalid bus catalogue');
  return routes;
}

export function busRouteGroup(name: string) {
  const prefix = name.match(/^[A-Z]+/i)?.[0];
  if (prefix) return prefix.toUpperCase();
  const hundred = Math.floor(Number.parseInt(name, 10) / 100) * 100;
  return `${hundred || 1}–${hundred + 99}`;
}
