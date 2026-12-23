import type { BusStop } from './busStops';
import type { Stations } from './stations';

function stationKey(name: string) {
  return name
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .replace(/\blondon\s+(?!bridge\b|fields\b|road\b)/, '')
    .replace(/\bintern'l\b/g, 'international')
    .replace(/\bking'?s x\b/g, 'kings cross')
    .replace(/\bst\.?\s*$/, 'street')
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]/g, '');
}

export function stopStationSymbols(stop: BusStop, stations?: Stations) {
  const parts = (stop.stopName ?? stop.name).split('/').map((part) => part.trim());
  if (!stations)
    return parts.flatMap((part, partIndex) =>
      /\bPier\b$/i.test(part) ? [{ partIndex, icon: 'river', label: 'River services' }] : [],
    );
  return parts.flatMap((part, partIndex) => {
    const base = part
      .replace(/\s+dlr(?:\s+(?:station|stn))?$/i, '')
      .replace(
        /\s+(?:(?:bus|coach|railway|rail|underground|tube|elizabeth line)\s+)?(?:station|stn)s?\b.*$/i,
        '',
      );
    const keys = new Set([stationKey(part), stationKey(base)]);
    if (base !== part && base.includes(' & ')) {
      for (const name of base.split(' & ')) keys.add(stationKey(name));
    }
    const interchanges = new Set<string>();
    for (const { geometry, properties } of stations.features) {
      const [lon, lat] = geometry.coordinates;
      const metres = Math.hypot(
        (lon - stop.coordinates[0]) * 69500,
        (lat - stop.coordinates[1]) * 111200,
      );
      if (metres > (base === part ? 200 : 750)) continue;
      if (keys.has(stationKey(properties.name))) interchanges.add(properties.interchange);
    }
    const modes = new Set(
      stations.features
        .filter((f) => interchanges.has(f.properties.interchange))
        .map((f) => f.properties.mode),
    );
    const symbols = [];
    if (modes.has('tube') || modes.has('elizabeth'))
      symbols.push({
        partIndex,
        icon: 'tfl',
        label: [modes.has('tube') && 'London Underground', modes.has('elizabeth') && 'Elizabeth line']
          .filter(Boolean)
          .join(' and '),
      });
    if (modes.has('overground') && !modes.has('tube') && !modes.has('elizabeth'))
      symbols.push({ partIndex, icon: 'overground', label: 'London Overground' });
    if (modes.has('rail')) symbols.push({ partIndex, icon: 'rail', label: 'National Rail' });
    if (modes.has('dlr') && !symbols.some((symbol) => symbol.icon === 'tfl'))
      symbols.push({ partIndex, icon: 'dlr', label: 'DLR' });
    if (/\bPier\b$/i.test(part)) symbols.push({ partIndex, icon: 'river', label: 'River services' });
    if (/\bbus\s+(?:stations?|stns?)\b/i.test(part)) {
      return symbols.filter(
        (symbol) => symbol.icon !== 'tfl' && symbol.icon !== 'overground' && symbol.icon !== 'rail',
      );
    }
    return symbols;
  });
}
