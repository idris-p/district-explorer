import { useSignFonts } from './useSignFonts';
import { useMemo } from 'react';
import { streetSignLayout } from './streetSignLayout';

const font = '"Sign Transport", sans-serif';
const padding = 8;

export default function CroydonStreetSign({ name }: { name: string }) {
  const loaded = useSignFonts('38px ' + font);
  const { lines, size, width, height, baselines } = useMemo(() => {
    const ctx = document.createElement('canvas').getContext('2d')!;
    ctx.font = '38px ' + font;
    const layout = streetSignLayout(
      name.toUpperCase(),
      380 - 2 * padding,
      38,
      (text) => ctx.measureText(text).width,
      0,
    );
    ctx.font = layout.size + 'px ' + font;
    let bottom = padding;
    const baselines = layout.lines.map((line, i) => {
      const metrics = ctx.measureText(line);
      const baseline = bottom + (i ? 8 : 0) + metrics.actualBoundingBoxAscent;
      bottom = baseline + metrics.actualBoundingBoxDescent;
      return baseline;
    });
    return {
      ...layout,
      width: Math.ceil(layout.width) + 2 * padding,
      height: bottom + padding,
      baselines,
    };
  }, [name, loaded]);
  return (
    <svg
      className="street-sign"
      viewBox={`0 0 ${width} ${height}`}
      style={{ width: (100 * width) / 380 + '%' }}
      role="img"
      aria-label={name}
    >
      <rect
        x="2"
        y="2"
        width={width - 4}
        height={height - 4}
        rx="4"
        fill="white"
        stroke="black"
        strokeWidth="4"
      />
      {lines.map((line, i) => (
        <text
          key={i}
          x={width / 2}
          y={baselines[i]}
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
