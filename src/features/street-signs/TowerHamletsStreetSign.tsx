import { useSignFonts } from './useSignFonts';
import { useMemo } from 'react';
import { streetSignLayout } from './streetSignLayout';

const font = '"Sign Goudy", serif';
const borough = 'LONDON BOROUGH OF TOWER HAMLETS';
const red = '#c8102e';
const padding = 16;
const postcodeSize = 22;
const minimumSingleLineScale = 0.75;
const available = 380 - 2 * padding;

export default function TowerHamletsStreetSign({ name, postcode }: { name: string; postcode: string }) {
  const loaded = useSignFonts('bold 36px ' + font);
  const code = postcode === 'Unavailable' ? '' : postcode;
  const { lines, scale, width } = useMemo(() => {
    const ctx = document.createElement('canvas').getContext('2d')!;
    const measure = (value: string) => ctx.measureText(value).width;
    ctx.font = 'bold 14px ' + font;
    const captionWidth = measure(borough);
    ctx.font = 'bold ' + postcodeSize + 'px ' + font;
    const codeWidth = measure(code);
    const gap = code ? 7 : 0;
    ctx.font = 'bold 36px ' + font;
    const nameWidth = Math.max(1, available - codeWidth - gap);
    const wrapAt = (available - gap) / minimumSingleLineScale - codeWidth;
    const { lines } = streetSignLayout(name.toUpperCase(), nameWidth, 36, measure, wrapAt);
    const widest = Math.max(...lines.map(measure));
    const lastRow = measure(lines[lines.length - 1]) + codeWidth;
    const scale = Math.min(1, available / Math.max(1, widest), (available - gap) / Math.max(1, lastRow));
    const width = 2 * padding + Math.ceil(Math.max(captionWidth, widest * scale, lastRow * scale + gap));
    return { lines, scale, width };
  }, [name, code, loaded]);
  const height = 83 + (lines.length - 1) * 39;
  return (
    <svg
      className="street-sign"
      viewBox={`0 0 ${width} ${height}`}
      style={{ width: (100 * width) / 380 + '%' }}
      role="img"
      aria-label={[name, code, borough].filter(Boolean).join(', ')}
    >
      <rect x=".5" y=".5" width={width - 1} height={height - 1} fill="white" stroke="black" />
      <rect
        x="5"
        y="5"
        width={width - 10}
        height={height - 10}
        fill="none"
        stroke="black"
        strokeWidth="2.5"
      />
      <g fontFamily={font} fontWeight="bold">
        {lines.map((line, i) => (
          <text key={i} x={padding} y={44 + i * 39} fill="black" fontSize={36 * scale}>
            {line}
          </text>
        ))}
        {code && (
          <text
            x={width - padding}
            y={44 + (lines.length - 1) * 39}
            textAnchor="end"
            fill={red}
            fontSize={postcodeSize * scale}
          >
            {code}
          </text>
        )}
        <text x={width / 2} y={height - 16} textAnchor="middle" fontSize="14" fill={red}>
          {borough}
        </text>
      </g>
    </svg>
  );
}
