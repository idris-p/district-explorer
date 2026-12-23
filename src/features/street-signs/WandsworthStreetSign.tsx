import { useSignFonts } from './useSignFonts';
import { useMemo } from 'react';
import { streetSignLayout } from './streetSignLayout';

const streetFont = '"Bexley Kindersley", serif';
const postcodeFont = '"Times New Roman", "Sign Times New Roman", serif';
const padding = 12;
const available = 380 - 2 * padding;

export default function WandsworthStreetSign({ name, postcode }: { name: string; postcode: string }) {
  const loaded = useSignFonts('36px ' + streetFont, '21px ' + postcodeFont);

  const code = postcode === 'Unavailable' ? '' : postcode;
  const { lines, scale, width } = useMemo(() => {
    const ctx = document.createElement('canvas').getContext('2d')!;
    const measure = (value: string) => ctx.measureText(value).width;
    ctx.font = '21px ' + postcodeFont;
    const suffixWidth = code ? measure(code) + 12 : 0;
    ctx.font = '36px ' + streetFont;
    const room = Math.max(1, available - suffixWidth);
    const { lines } = streetSignLayout(name.toUpperCase(), room, 36, measure, room);
    const widest = Math.max(
      ...lines.map((line, i) => measure(line) + (i === lines.length - 1 ? suffixWidth : 0)),
    );
    return {
      lines,
      scale: Math.min(1, available / Math.max(1, widest)),
      width: 2 * padding + Math.min(available, Math.ceil(widest)),
    };
  }, [name, code, loaded]);

  const baseline = (i: number) => padding + (28 + i * 38) * scale;
  const lastBaseline = baseline(lines.length - 1);
  const height = lastBaseline + padding;
  return (
    <svg
      className="street-sign"
      viewBox={`0 0 ${width} ${height}`}
      style={{ width: (100 * width) / 380 + '%' }}
      role="img"
      aria-label={[name, code, 'Wandsworth'].filter(Boolean).join(', ')}
    >
      <rect
        x="1"
        y="1"
        width={width - 2}
        height={height - 2}
        rx="4"
        fill="white"
        stroke="black"
        strokeWidth="2"
      />
      {lines.map((line, i) => (
        <text
          key={i}
          x={padding}
          y={baseline(i)}
          fontFamily={streetFont}
          fontSize={36 * scale}
          fill="black"
        >
          {line}
        </text>
      ))}
      {code && (
        <text
          x={width - padding}
          y={lastBaseline}
          textAnchor="end"
          fontFamily={postcodeFont}
          fontSize={21 * scale}
          fill="#c00"
        >
          {code}
        </text>
      )}
    </svg>
  );
}
