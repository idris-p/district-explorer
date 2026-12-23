import { useSignFonts } from './useSignFonts';
import { useMemo } from 'react';
import { streetSignLayout } from './streetSignLayout';

const font = '"Sign DIN Medium", sans-serif';
const green = '#006e69';
const width = 380,
  inset = 14,
  logoWidth = 82,
  logoHeight = 51;
const maxWidth = width - 2 * inset - logoWidth - 12;
const streetSize = 36,
  placeSize = 15,
  topInset = 15;

export default function HillingdonStreetSign({
  name,
  locality = '',
}: {
  name: string;
  locality?: string;
}) {
  const loaded = useSignFonts('500 36px ' + font);
  const place = locality.toUpperCase();
  const { lines, size, baselines, localitySize, contentHeight } = useMemo(() => {
    const ctx = document.createElement('canvas').getContext('2d')!;
    const measure = (text: string) => ctx.measureText(text).width;
    ctx.font = '500 ' + streetSize + 'px ' + font;
    const street = streetSignLayout(name.toUpperCase(), maxWidth, streetSize, measure, maxWidth);
    ctx.font = '500 ' + street.size + 'px ' + font;
    let bottom = 0;
    const baselines = street.lines.map((line) => {
      const metrics = ctx.measureText(line);
      const y = bottom + metrics.actualBoundingBoxAscent;
      bottom = y + metrics.actualBoundingBoxDescent + 6;
      return y;
    });
    ctx.font = '500 ' + placeSize + 'px ' + font;
    const localitySize = placeSize * Math.min(1, maxWidth / Math.max(1, measure(place)));
    const contentHeight = Math.max(logoHeight, Math.ceil(bottom + localitySize));
    const offset = topInset + (contentHeight - bottom - localitySize) / 2;
    return { ...street, baselines: baselines.map((y) => y + offset), localitySize, contentHeight };
  }, [name, place, loaded]);
  const height = topInset + contentHeight + 31;
  return (
    <svg
      className="street-sign"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={[name, locality, 'Hillingdon'].filter(Boolean).join(', ')}
      fontFamily={font}
      fontWeight="500"
    >
      <rect width={width} height={height} fill="#fff" />
      <image
        href="/icons/boroughs/hillingdon.webp"
        x={inset}
        y={topInset + (contentHeight - logoHeight) / 2 + 6}
        width={logoWidth}
        height={logoHeight}
      />
      <g textAnchor="end">
        {lines.map((line, i) => (
          <text key={i} x={width - inset} y={baselines[i]} fontSize={size} fill="#000">
            {line}
          </text>
        ))}
        <text x={width - inset} y={topInset + contentHeight} fontSize={localitySize} fill={green}>
          {place}
        </text>
      </g>
      <path
        transform={`translate(0 ${height})`}
        fill={green}
        d="M0 -9 C110 -39 233 17 380 -18 L380 0 H0 Z"
      />
      <rect
        x="0.75"
        y="0.75"
        width={width - 1.5}
        height={height - 1.5}
        fill="none"
        stroke="#000"
        strokeWidth="1.5"
      />
    </svg>
  );
}
