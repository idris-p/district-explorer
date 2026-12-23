// Preserve marker order. Route and polygon keys represent unordered sets.
export function mapSelectionKeys(selected: readonly string[]) {
  const buses: string[] = [],
    stops: string[] = [],
    stations: string[] = [],
    postcodes: string[] = [],
    rail: string[] = [],
    overlays: string[] = [];
  for (const id of selected) {
    if (id.startsWith('bus:')) buses.push(id);
    else if (id.startsWith('bus-stop:')) stops.push(id);
    else if (id.startsWith('station:')) stations.push(id);
    else {
      overlays.push(id);
      if (id.startsWith('postcode:')) postcodes.push(id);
      else if (/^(tube|overground|tfl|national-rail):/.test(id)) rail.push(id);
    }
  }
  return {
    busIds: buses.sort().join('|'),
    stopIds: stops.join('|'),
    stationIds: stations.join('|'),
    postcodeIds: postcodes.sort().join('|'),
    railIds: rail.sort().join('|'),
    overlayKey: overlays.join('|'),
  };
}
