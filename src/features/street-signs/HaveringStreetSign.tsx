import { useSignFonts } from './useSignFonts';
import { useMemo } from 'react';
import { streetSignLayout } from './streetSignLayout';

const font = '"Bexley Kindersley", serif';
const padding = 12;

export default function HaveringStreetSign({ name }: { name: string }) {
  const loaded = useSignFonts('36px ' + font);
  const { lines, size, width } = useMemo(() => {
    const ctx = document.createElement('canvas').getContext('2d')!;
    ctx.font = '36px ' + font;
    const layout = streetSignLayout(
      name.toUpperCase(),
      380 - 2 * padding,
      36,
      (text) => ctx.measureText(text).width,
    );
    return { ...layout, width: Math.ceil(layout.width) + 2 * padding };
  }, [name, loaded]);
  const height = 40 + (lines.length - 1) * 38 + padding;
  return (
    <svg
      className="street-sign"
      viewBox={`0 0 ${width} ${height}`}
      style={{ width: (100 * width) / 380 + '%' }}
      role="img"
      aria-label={[name, 'Havering'].join(', ')}
    >
      <rect
        x="1.5"
        y="1.5"
        width={width - 3}
        height={height - 3}
        rx="5"
        fill="white"
        stroke="black"
        strokeWidth="3"
      />
      {lines.map((line, i) => (
        <text
          key={i}
          x={width / 2}
          y={40 + i * 38}
          textAnchor="middle"
          fontFamily={font}
          fontSize={size}
          fill="black"
        >
          {line}
        </text>
      ))}
    </svg>
  );
}
