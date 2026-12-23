import { useSignFonts } from './useSignFonts';
import { useMemo } from 'react';
import { streetSignLayout } from './streetSignLayout';

const font = '"Greenwich Helvetica", Helvetica, Arial, sans-serif';
const teal = '#007686';
const padding = 14;
const crestWidth = 42;
const postcodeScale = 0.65;
const gap = 12;
const available = 380 - 2 * padding - crestWidth - gap;

export default function BarnetStreetSign({ name, postcode }: { name: string; postcode: string }) {
  const loaded = useSignFonts('bold 34px ' + font);
  const code = postcode
    .split(',')
    .map((value) => value.trim())
    .filter((value) => /^NW?\d+$/.test(value))
    .join(', ');
  const { lines, size, width } = useMemo(() => {
    const ctx = document.createElement('canvas').getContext('2d')!;
    ctx.font = 'bold 34px ' + font;
    const measure = (text: string) => ctx.measureText(text).width;
    const suffixWidth = code ? measure(' ' + code) * postcodeScale : 0;
    const limit = Math.max(1, available - suffixWidth);
    const { lines } = streetSignLayout(name.toUpperCase(), limit, 34, measure, limit);
    const widest = Math.max(
      ...lines.map((line, i) => measure(line) + (i === lines.length - 1 ? suffixWidth : 0)),
    );
    const size = 34 * Math.min(1, available / Math.max(1, widest));
    return { lines, size, width: Math.ceil((widest * size) / 34) + 2 * padding + gap + crestWidth };
  }, [name, code, loaded]);
  const height = 96;
  const band = `M1 8A8 8 0 0 1 9 1H${width - 9}A8 8 0 0 1 ${width - 1} 8Z`;
  return (
    <svg
      className="street-sign"
      viewBox={`0 0 ${width} ${height}`}
      style={{ width: (100 * width) / 380 + '%' }}
      role="img"
      aria-label={[name, code, 'London Borough of Barnet'].filter(Boolean).join(', ')}
    >
      <rect
        x=".5"
        y=".5"
        width={width - 1}
        height={height - 1}
        rx="8.5"
        fill="white"
        stroke="black"
        strokeWidth="1"
      />
      <path d={band} fill={teal} />
      <path d={band} fill={teal} transform={`translate(0 ${height}) scale(1 -1)`} />
      <g fontFamily={font} fontWeight="bold" fontSize={size} fill="black">
        {lines.map((line, i) => (
          <text key={i} x={padding} y={height / 2 + size * (0.36 + i - (lines.length - 1) / 2)}>
            {line}
            {code && i === lines.length - 1 && (
              <tspan fontSize={size * postcodeScale}>{' ' + code}</tspan>
            )}
          </text>
        ))}
      </g>
      <image
        href="/icons/boroughs/barnet.svg"
        x={width - padding - crestWidth}
        y="12"
        width={crestWidth}
        height="72"
      />
    </svg>
  );
}
