import { useSignFonts } from './useSignFonts';
import { useMemo } from 'react';
import { streetSignLayout } from './streetSignLayout';

const streetFont = '"Bexley Kindersley", serif';
const transport = '"Sign Transport", sans-serif';
const inset = 20,
  maxWidth = 380 - 2 * inset;
const lineGap = 8,
  localityGap = 14,
  bottomInset = 15,
  localitySize = 15;

export default function RichmondStreetSign({
  name,
  locality = '',
}: {
  name: string;
  locality?: string;
}) {
  const loaded = useSignFonts('36px ' + streetFont, localitySize + 'px ' + transport);
  const place = locality.replace(/^(Richmond|Kingston) upon Thames$/i, (_, town: string) =>
    town.toLowerCase() === 'kingston' ? 'Kingston' : 'Richmond',
  );
  const { lines, size, baselines, width, height, placeSize } = useMemo(() => {
    const ctx = document.createElement('canvas').getContext('2d')!;
    const measure = (text: string) => ctx.measureText(text).width;
    ctx.font = '36px ' + streetFont;
    const street = streetSignLayout(name.toUpperCase(), maxWidth, 36, measure, (maxWidth * 36) / 30);
    ctx.font = street.size + 'px ' + streetFont;
    let bottom = inset;
    const baselines = street.lines.map((line) => {
      const metrics = ctx.measureText(line);
      const y = bottom + metrics.actualBoundingBoxAscent;
      bottom = y + metrics.actualBoundingBoxDescent + lineGap;
      return y;
    });
    ctx.font = localitySize + 'px ' + transport;
    const placeWidth = measure(place);
    const placeSize = localitySize * Math.min(1, maxWidth / Math.max(1, placeWidth));
    const width = 2 * inset + Math.ceil(Math.max(street.width, Math.min(maxWidth, placeWidth)));
    ctx.font = placeSize + 'px ' + transport;
    const height = Math.ceil(
      bottom -
        lineGap +
        localityGap +
        ctx.measureText(place || 'H').actualBoundingBoxAscent +
        bottomInset,
    );
    return { ...street, baselines, width, height, placeSize };
  }, [name, place, loaded]);
  return (
    <svg
      className="street-sign"
      viewBox={`0 0 ${width} ${height}`}
      style={{ width: (100 * width) / 380 + '%' }}
      role="img"
      aria-label={[name, place].filter(Boolean).join(', ')}
    >
      <rect
        x="0.75"
        y="0.75"
        width={width - 1.5}
        height={height - 1.5}
        rx="8"
        fill="#fff"
        stroke="#000"
        strokeWidth="1.5"
      />
      {lines.map((line, i) => (
        <text
          key={i}
          x={width / 2}
          y={baselines[i]}
          textAnchor="middle"
          fontFamily={streetFont}
          fontSize={size}
          fill="#000"
        >
          {line}
        </text>
      ))}
      <text
        x={width - inset}
        y={height - bottomInset}
        textAnchor="end"
        fontFamily={transport}
        fontSize={placeSize}
        fill="#c8102e"
      >
        {place}
      </text>
    </svg>
  );
}
