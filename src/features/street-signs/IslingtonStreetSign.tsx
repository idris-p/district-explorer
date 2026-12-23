import { useSignFonts } from './useSignFonts';
import { streetSignLayout } from './streetSignLayout';

const inset = 12;
const available = 380 - 2 * inset;

export default function IslingtonStreetSign({
  name,
  postcode,
  borough = 'Islington',
}: {
  name: string;
  postcode: string;
  borough?: 'Islington' | 'Brent';
}) {
  const heading = 'LONDON BOROUGH OF ' + borough.toUpperCase();
  const isBrent = borough === 'Brent';
  const headingSize = isBrent ? 14 : 16;
  const postcodeSize = isBrent ? 21 : 26;
  const font = isBrent ? '"Sign Transport", sans-serif' : '"Sign Ministry", sans-serif';
  const streetFont = isBrent ? '"Sign Transport Heavy", sans-serif' : font;
  useSignFonts('36px ' + streetFont, '16px ' + font);

  const code =
    postcode === 'Unavailable'
      ? ''
      : postcode
          .toUpperCase()
          .split(',')
          .map((district) =>
            isBrent
              ? district.trim().replace(/\./g, '')
              : (district.trim().match(/\d+|[^\d]/g) ?? []).join('.'),
          )
          .join(', ');
  const ctx = document.createElement('canvas').getContext('2d')!;
  const measure = (text: string) => ctx.measureText(text).width;
  ctx.font = headingSize + 'px ' + font;
  const headingMetrics = ctx.measureText(heading);
  const headingWidth = headingMetrics.width;
  const headingBaseline = isBrent ? inset + headingMetrics.actualBoundingBoxAscent : 25;
  ctx.font = postcodeSize + 'px ' + font;
  const codeMetrics = ctx.measureText(code);
  const codeWidth = codeMetrics.width;
  const below = isBrent && !!code;
  const gap = code && !below ? 12 : 0;
  ctx.font = '36px ' + streetFont;
  const { lines } = streetSignLayout(
    name.toUpperCase(),
    available,
    36,
    measure,
    below ? available : available - codeWidth - gap,
  );
  const lastWidth = below ? codeWidth : measure(lines[lines.length - 1]) + codeWidth;
  const widest = Math.max(...lines.map(measure));
  const scale = Math.min(1, available / Math.max(1, widest), (available - gap) / Math.max(1, lastWidth));
  const width = 2 * inset + Math.ceil(Math.max(headingWidth, widest * scale, lastWidth * scale + gap));
  const capHeight = ctx.measureText('H').actualBoundingBoxAscent;
  const baseline = (index: number) =>
    isBrent
      ? headingBaseline + 10 + (capHeight + index * (capHeight + 6)) * scale
      : 36 + (30 + index * 38) * scale;
  const lastBaseline = baseline(lines.length - 1);
  const postcodeBaseline = lastBaseline + (below ? 8 + codeMetrics.actualBoundingBoxAscent * scale : 0);
  const height = postcodeBaseline + (isBrent ? 11 : 16);

  return (
    <svg
      className="street-sign"
      viewBox={`0 0 ${width} ${height}`}
      style={{ width: (100 * width) / 380 + '%' }}
      role="img"
      aria-label={[name, postcode === 'Unavailable' ? '' : postcode, heading].filter(Boolean).join(', ')}
    >
      <rect
        x="2"
        y="2"
        width={width - 4}
        height={height - 4}
        rx="5"
        fill={isBrent ? '#fff9dc' : 'white'}
        stroke="black"
        strokeWidth="4"
      />

      <g fontFamily={font}>
        <text
          x={width / 2}
          y={headingBaseline}
          textAnchor="middle"
          fontSize={headingSize}
          fill="#c8102e"
        >
          {heading}
        </text>
        {lines.map((line, index) => (
          <text
            key={index}
            fontFamily={streetFont}
            x={isBrent ? width / 2 : inset}
            textAnchor={isBrent ? 'middle' : 'start'}
            y={baseline(index)}
            fontSize={36 * scale}
            fill="black"
          >
            {line}
          </text>
        ))}
        {code && (
          <text
            x={width - inset}
            y={postcodeBaseline}
            textAnchor="end"
            fontSize={postcodeSize * scale}
            fill="#c8102e"
          >
            {code}
          </text>
        )}
      </g>
    </svg>
  );
}
