import BusStandFlag, { flagWidth as width } from './BusStandFlag';
import { useEffect, useId, useState } from 'react';
import { stopStationSymbols } from './stopStationSymbols';
import type { Stations } from './stations';
import type { BusStop } from './busStops';

const roundelHeight = 301;
const roundelWidth = (roundelHeight * 158.36) / 128.68;
const roundelVerticalGap = 34;
const roundelPanelHeight = roundelHeight + 2 * roundelVerticalGap;
const roundelStripeHeight = 40;
const roundelStripeMargin = 6;
const panelTextWidth = width - 2 * 4;
const stationSymbolGap = 9;
const cellWidth = width / 3;
const rowHeight = 125;
const routeOrder = new Intl.Collator('en-GB', { numeric: true });
function expressColour(name: string) {
  if (/^BL\d+$/i.test(name)) return '#5a3a29';
  if (/^SL\d+$/i.test(name)) return '#dc241f';
}
const night = (name: string) => /^N\d/i.test(name);

function panelLines(
  text: string,
  size: number,
  context: CanvasRenderingContext2D | null,
  maxWidth = panelTextWidth,
  firstWordPrefix = '',
) {
  const lines: string[] = [];
  let line = '';
  if (context) context.font = `${size}px Railway, Arial`;
  for (const word of text.split(/\s+/)) {
    const next = line ? line + ' ' + word : firstWordPrefix + word;
    if (line && (context?.measureText(next).width ?? next.length * size * 0.55) > maxWidth) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

function destinationLines(
  text: string,
  size: number,
  context: CanvasRenderingContext2D | null,
  maxWidth: number,
  prefix: string,
) {
  const rows = panelLines(text, size, context, maxWidth, prefix);
  const fits = (line: string) =>
    (context?.measureText(line).width ?? line.length * size * 0.55) <= maxWidth;
  // Work from the bottom so each move can use space freed on the following row.
  for (let i = rows.length - 2; i >= 0; i--) {
    const left = rows[i];
    const right = rows[i + 1];
    const split = left.match(/^(.*(?:,|\bor))\s+(.+)$/);
    if (!split || /^(?:or\b|,)/.test(right) || /(?:,|\bor)$/.test(left)) continue;
    // A name spanning another row still wouldn't be whole after this move.
    if (i + 2 < rows.length && !/(?:,|\bor\b)/.test(right) && !/^or\b/.test(rows[i + 2])) continue;
    const joined = split[2] + ' ' + right;
    if (fits(joined)) {
      rows[i] = split[1];
      rows[i + 1] = joined;
    }
  }
  for (let i = rows.length - 2; i >= 0; i--) {
    if (!rows[i].endsWith(' or')) continue;
    const next = 'or ' + rows[i + 1];
    if (fits(next)) {
      rows[i] = rows[i].slice(0, -3);
      rows[i + 1] = next;
    }
  }
  return rows;
}

const destinationPanelHeight = 125;
// Leave room for two normal 43-unit lines between the panel margins.
const destinationVerticalMargin = (destinationPanelHeight - 2 * 43) / 2;
const directionTextWidth = width - 2 * 12;

function fitDestinations(text: string, context: CanvasRenderingContext2D | null, header: boolean) {
  for (let size = 38; ; size = size > 1 ? size - 1 : size / 2) {
    const rows = destinationLines(text, size, context, directionTextWidth, header ? '' : 'towards ');
    const step = (size * 43) / 38;
    const headingSize = (size * 31) / 38;
    const fitsWidth = rows.every(
      (line) => (context?.measureText(line).width ?? line.length * size * 0.55) <= directionTextWidth,
    );
    const descent = 0;
    if (context && header) context.font = `${headingSize}px Railway, Arial`;
    const ascent =
      context?.measureText('H').actualBoundingBoxAscent ?? (header ? headingSize : size) * 0.72;
    if (!header && rows.length === 1 && fitsWidth) {
      return {
        rows,
        size,
        step,
        headingSize,
        baseline: (destinationPanelHeight + ascent - descent) / 2,
      };
    }
    const span = step * (rows.length - 1 + Number(header));
    const height = ascent + span + descent;
    if (fitsWidth && height <= destinationPanelHeight - 2 * destinationVerticalMargin) {
      return { rows, size, step, headingSize, baseline: (destinationPanelHeight - height) / 2 + ascent };
    }
  }
}

function isSingleDestination(text: string) {
  // These place names contain conjunctions that also separate destinations in the feed.
  const name = text.replace(
    /\b(?:Elephant (?:and|&) Castle|Highbury (?:and|&) Islington|Hayes (?:and|&) Harlington|Totteridge (?:and|&) Whetstone)\b/gi,
    'place',
  );
  return !/[,/;&]|\b(?:or|and)\b/i.test(name);
}

export default function BusStopFlag({
  stop,
  names,
  stations,
  onRoutes,
  towardsLayout,
}: {
  stop: BusStop;
  names: Map<string, string>;
  stations?: Stations;
  onRoutes?: (ids: string[]) => void;
  towardsLayout?: 'inline' | 'header';
}) {
  const overgroundFilterId = useId();
  const [, setFontReady] = useState(false);
  useEffect(() => {
    let mounted = true;
    Promise.all([document.fonts.load('40px Railway'), document.fonts.load('56px Johnston Bold')]).then(
      () => {
        if (mounted) setFontReady(true);
      },
    );
    return () => {
      mounted = false;
    };
  }, []);
  const context =
    typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
  const name = stop.stopName ?? stop.name;
  const nameParts = name
    .split('/')
    .map((part) => part.trim())
    .filter(Boolean);
  const symbols = stopStationSymbols(stop, stations);
  const nameHeight = 125;
  const nameMargin = 12;
  const nameWidth = width - 2 * nameMargin;
  const nameVerticalMargin = 9;
  const nameLayout = () => {
    for (let scale = 1; ; scale = scale > 0.01 ? scale - 0.01 : scale / 2) {
      const nameRows = nameParts.map((part, index) => {
        const size = (index === 0 ? 44 : 32) * scale;
        const icons = symbols.filter((symbol) => symbol.partIndex === index);
        const hasDlr = icons.some((symbol) => symbol.icon === 'dlr');
        if (context) context.font = `italic ${size}px Railway, Arial`;
        const dlrWidth = context?.measureText('DLR').width ?? size * 2;
        let iconSpace = 0;
        const placedIcons = icons.map((symbol) => {
          const width =
            symbol.icon === 'dlr'
              ? dlrWidth
              : size *
                0.8 *
                (symbol.icon === 'rail'
                  ? 3840 / 2416
                  : symbol.icon === 'river'
                    ? 1539 / 762
                    : 250 / 204);
          const offset = iconSpace + stationSymbolGap * scale;
          iconSpace = offset + width;
          return { ...symbol, width, offset };
        });
        if (hasDlr) part = part.replace(/\s+dlr(?=\s+(?:stn|station)$|$)/i, '');
        const rows = panelLines(part, size, context, nameWidth - iconSpace);
        return { size, icons: placedIcons, iconSpace, rows, step: (index === 0 ? 51 : 38) * scale };
      });
      const textHeight = nameRows.reduce((sum, part) => sum + part.rows.length * part.step, 0);
      if (
        textHeight <= nameHeight - 2 * nameVerticalMargin &&
        nameRows.every((part) =>
          part.rows.every((line, index) => {
            if (context) context.font = `${part.size}px Railway, Arial`;
            const measured = context?.measureText(line).width ?? line.length * part.size * 0.55;
            return measured + (index === part.rows.length - 1 ? part.iconSpace : 0) <= nameWidth;
          }),
        )
      )
        return { nameRows, textHeight };
    }
  };
  const { nameRows, textHeight } = nameLayout();
  const nameY =
    stop.type === 'Bus stand' ? 390 : roundelPanelHeight + roundelStripeHeight + roundelStripeMargin;
  const firstSize = nameRows[0]?.size ?? 44;
  const lastPart = nameRows[nameRows.length - 1];
  if (context) context.font = `${firstSize}px Railway, Arial`;
  const firstCap = context?.measureText('H').actualBoundingBoxAscent ?? firstSize * 0.72;
  const firstBaseline = (nameRows[0]?.step ?? 51) - firstSize * 0.24;
  const lastBaseline = (lastPart?.rows.length ?? 1) * lastPart.step - lastPart.size * 0.24;
  const baselineSpan =
    textHeight - (lastPart?.rows.length ?? 1) * lastPart.step + lastBaseline - firstBaseline;
  const textTop = nameY + (nameHeight - firstCap - baselineSpan) / 2 + firstCap - firstBaseline;
  const namePanel = (
    <>
      <defs>
        <filter id={overgroundFilterId} colorInterpolationFilters="sRGB">
          <feFlood floodColor="#53565a" />
          <feComposite in2="SourceAlpha" operator="in" />
        </filter>
      </defs>
      <rect y={nameY} width={width} height={nameHeight} fill="#53565a" />
      <g fill="white" textAnchor="middle">
        {nameRows.map(({ rows, size, icons, iconSpace, step }, partIndex) => {
          const precedingHeight = nameRows
            .slice(0, partIndex)
            .reduce((sum, part) => sum + part.rows.length * part.step, 0);
          return rows.map((line, index) => {
            const last = index === rows.length - 1;
            const reserved = last ? iconSpace : 0;
            if (context) context.font = `${size}px Railway, Arial`;
            const measured = context?.measureText(line).width ?? line.length * size * 0.55;
            const fitted = Math.min(measured, nameWidth - reserved);
            const y = textTop + precedingHeight + step - size * 0.24 + index * step;
            return (
              <g key={partIndex + '-' + index}>
                <text
                  x={(width - reserved) / 2}
                  y={y}
                  fontSize={size}
                  textLength={fitted < measured ? fitted : undefined}
                  lengthAdjust="spacingAndGlyphs"
                >
                  {line}
                </text>
                {last &&
                  icons.map((symbol) => {
                    const x = (width + fitted - reserved) / 2 + symbol.offset;
                    if (symbol.icon === 'dlr')
                      return (
                        <text
                          key="dlr"
                          x={x}
                          y={y}
                          textAnchor="start"
                          fontSize={size}
                          fontStyle="italic"
                          style={{ fontSynthesis: 'style' }}
                        >
                          DLR
                        </text>
                      );
                    if (symbol.icon === 'overground')
                      return (
                        <g key="overground">
                          <rect
                            x={x}
                            y={y - size * 0.8}
                            width={symbol.width}
                            height={size * 0.8}
                            rx={size * 0.1}
                            fill="white"
                          />
                          <image
                            href="/icons/transport/tfl.svg"
                            x={x + symbol.width * 0.08}
                            y={y - size * 0.736}
                            width={symbol.width * 0.84}
                            height={size * 0.672}
                            filter={`url(#${overgroundFilterId})`}
                          />
                        </g>
                      );
                    if (symbol.icon === 'river')
                      return (
                        <image
                          key="river"
                          href="/icons/transport/river.png"
                          x={x}
                          y={y - size * 0.76}
                          width={symbol.width}
                          height={size * 0.8}
                        />
                      );
                    return (
                      <image
                        key={symbol.icon}
                        href={`/icons/transport/${symbol.icon}.svg`}
                        x={x}
                        y={y - size * 0.76}
                        width={symbol.width}
                        height={size * 0.8}
                        style={{ filter: 'brightness(0) invert(1)' }}
                      />
                    );
                  })}
              </g>
            );
          });
        })}
      </g>
    </>
  );
  if (stop.type === 'Bus stand')
    return (
      <BusStandFlag height={nameY + nameHeight} name={nameParts.join(', ')}>
        {namePanel}
        <line x1="0" x2={width} y1={nameY} y2={nameY} stroke="black" vectorEffect="non-scaling-stroke" />
      </BusStandFlag>
    );
  const towards = stop.towards?.trim().replace(/\bor\b/gi, 'or');
  const inlineLayout =
    towards && towardsLayout !== 'header' ? fitDestinations(towards, context, false) : undefined;
  const splitName = inlineLayout && inlineLayout.rows.length > 1 && !towardsLayout;
  const headingLayout =
    towards && (towardsLayout === 'header' || (splitName && isSingleDestination(towards)))
      ? fitDestinations(towards, context, true)
      : undefined;
  const header = !!headingLayout && (towardsLayout === 'header' || headingLayout.rows.length === 1);
  const layout = header ? headingLayout : inlineLayout;
  const routes = Array.from(new Set(stop.services)).map((id) => ({
    id,
    name: names.get(id) ?? id.slice(4),
  }));
  const schoolIds = new Set(
    routes.filter((route) => /^6\d{2}$/.test(route.name)).map((route) => route.id),
  );
  const services = routes
    .filter((route) => !schoolIds.has(route.id))
    .sort((a, b) => {
      const rank = (name: string) => (night(name) ? 2 : /^SL\d+$/i.test(name) ? 1 : 0);
      return rank(a.name) - rank(b.name) || routeOrder.compare(a.name, b.name);
    });
  const tiles: ((typeof services)[number] | 'school')[] = [...services];
  if (schoolIds.size) {
    const firstNight = services.findIndex((route) => night(route.name));
    tiles.splice(firstNight < 0 ? tiles.length : firstNight, 0, 'school');
  }
  const directionY = nameY + nameHeight;
  const directionHeight = layout ? destinationPanelHeight : 0;
  const tilesY = directionY + directionHeight;
  const rowCount = Math.ceil(tiles.length / 3);
  const loopGroups = [
    {
      prefix: 'SL',
      label: 'SUPERLOOP',
      colour: '#dc241f',
      ids: routes.filter((route) => /^SL\d+$/i.test(route.name)).map((route) => route.id),
    },
    {
      prefix: 'BL',
      label: 'BAKERLOOP',
      colour: '#5a3a29',
      ids: routes.filter((route) => /^BL\d+$/i.test(route.name)).map((route) => route.id),
    },
  ].filter((group) => group.ids.length);
  const loopY = tilesY + rowCount * rowHeight;
  const height = loopY + loopGroups.length * rowHeight;
  const horizontalDividers = [
    nameY,
    ...(directionHeight ? [directionY] : []),
    ...Array.from({ length: rowCount }, (_, row) => tilesY + row * rowHeight),
  ];
  return (
    <svg
      className="bus-stop-flag"
      preserveAspectRatio="none"
      viewBox={`0 0 ${width} ${height}`}
      textAnchor="middle"
      role={onRoutes ? 'group' : 'img'}
      aria-label={[
        ...nameParts,
        ...symbols.map((symbol) => symbol.label),
        stop.pointLetter && 'Stop ' + stop.pointLetter,
        towards && 'towards ' + towards,
        ...tiles.map((s) =>
          s === 'school'
            ? 'School Buses stop here'
            : [
                expressColour(s.name) && 'Express',
                s.name,
                stop.serviceHours?.[s.id] && '24 hours ' + stop.serviceHours[s.id],
              ]
                .filter(Boolean)
                .join(' '),
        ),
      ]
        .filter(Boolean)
        .join(', ')}
    >
      <rect width={width} height={height} fill="white" />
      <image
        href="/icons/transport/bus_stop_roundel.svg"
        x={(width - roundelWidth) / 2}
        y={roundelVerticalGap}
        width={roundelWidth}
        height={roundelHeight}
      />
      <rect
        x={roundelStripeMargin}
        y={roundelPanelHeight}
        width={width - 2 * roundelStripeMargin}
        height={roundelStripeHeight}
        fill="#ce0f23"
      />
      {namePanel}
      {layout && (
        <g>
          <rect y={directionY} width={width} height={directionHeight} fill="#e4e3df" />
          {header && (
            <text x={width / 2} y={directionY + layout.baseline} fontSize={layout.headingSize}>
              towards
            </text>
          )}
          {layout.rows.map((line, i) => (
            <text
              key={i}
              x={width / 2}
              y={directionY + layout.baseline + (i + Number(header)) * layout.step}
              fontSize={layout.size}
            >
              {line}
            </text>
          ))}
        </g>
      )}
      {Array.from({ length: rowCount * 3 }, (_, index) => {
        const tile = tiles[index];
        const route = tile === 'school' ? undefined : tile;
        const isNight = route && night(route.name);
        const expressFill = route && expressColour(route.name);
        const caption = expressFill ? 'Express' : isNight ? 'Night Bus' : undefined;
        const hours = route && stop.serviceHours?.[route.id];
        const ids = tile === 'school' ? [...schoolIds] : route ? [route.id] : [];
        const activate = ids.length && onRoutes ? () => onRoutes(ids) : undefined;
        return (
          <g
            key={index}
            {...(activate
              ? {
                  role: 'button',
                  tabIndex: 0,
                  'aria-label': route
                    ? `Show route ${route.name} on the map`
                    : 'Show all school routes serving this stop on the map',
                  onClick: activate,
                  onKeyDown: (event: React.KeyboardEvent<SVGGElement>) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      if (!event.repeat) activate();
                    }
                  },
                }
              : {})}
            transform={`translate(${(index % 3) * cellWidth} ${tilesY + Math.floor(index / 3) * rowHeight})`}
            fill={expressFill ? 'white' : undefined}
          >
            <rect
              width={cellWidth}
              height={rowHeight}
              fill={expressFill ?? (isNight ? '#b9d9ec' : 'white')}
            />
            {tile === 'school' && (
              <text x={cellWidth / 2} fontSize="27">
                {['School', 'Buses stop', 'here'].map((line, i) => (
                  <tspan key={line} x={cellWidth / 2} y={rowHeight / 2 + (i - 1) * 32} dy="0.5cap">
                    {line}
                  </tspan>
                ))}
              </text>
            )}
            {caption && (
              <text x={cellWidth / 2} y="30" fontSize="22">
                {caption}
              </text>
            )}
            {route && (
              <text
                x={cellWidth / 2}
                y={rowHeight / 2}
                dy="0.5cap"
                fontSize={Math.min(60, 205 / route.name.length)}
              >
                {route.name}
              </text>
            )}
            {hours && (
              <image
                x={(cellWidth - 114) / 2}
                y={caption ? 94 : 7}
                width="114"
                height="24"
                href={`/icons/transport/24h_${hours}.svg`}
              />
            )}
          </g>
        );
      })}
      {loopGroups.map((group, index) => {
        const activate = onRoutes ? () => onRoutes(group.ids) : undefined;
        if (context) context.font = '56px Johnston Bold';
        const labelWidth = context?.measureText(group.label).width ?? group.label.length * 56 * 0.55;
        const labelX = (width - 56 - 8 - labelWidth) / 2 + 56 + 8;
        return (
          <g
            key={group.prefix}
            transform={`translate(0 ${loopY + index * rowHeight})`}
            {...(activate
              ? {
                  role: 'button',
                  tabIndex: 0,
                  'aria-label': `Show all ${group.label} routes serving this stop on the map`,
                  onClick: activate,
                  onKeyDown: (event: React.KeyboardEvent<SVGGElement>) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      if (!event.repeat) activate();
                    }
                  },
                }
              : {})}
          >
            <rect width={width} height={rowHeight} fill="white" />
            <image
              href="/icons/transport/superloop.webp"
              x={labelX - 64}
              y="34.5"
              width="56"
              height="56"
            />
            <text
              x={labelX}
              y={rowHeight / 2}
              dy="0.5cap"
              textAnchor="start"
              fontFamily="Johnston Bold"
              fontSize="56"
              fill={group.colour}
            >
              {group.label}
            </text>
          </g>
        );
      })}
      <g stroke="black" pointerEvents="none">
        {[...horizontalDividers, ...loopGroups.map((_, index) => loopY + index * rowHeight)].map((y) => (
          <line key={y} x1="0" x2={width} y1={y} y2={y} vectorEffect="non-scaling-stroke" />
        ))}
        {rowCount > 0 &&
          [cellWidth, 2 * cellWidth].map((x) => (
            <line key={x} x1={x} x2={x} y1={tilesY} y2={loopY} vectorEffect="non-scaling-stroke" />
          ))}
        <rect
          width={width}
          height={height}
          fill="none"
          strokeWidth="2"
          vectorEffect="non-scaling-stroke"
        />
      </g>
    </svg>
  );
}
