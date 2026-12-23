import { useSignFonts } from './useSignFonts';
import { useMemo } from 'react';
import { streetSignLayout } from './streetSignLayout';

const fontFamily = '"Bexley Kindersley", serif';
const fontSize = 36;
const maxTextWidth = 348;
const minimumSingleLineScale = 0.75;
const horizontalPadding = 24;
const verticalPadding = 28;
const lineGap = 20;

export default function BromleyStreetSign({ name }: { name: string }) {
  const loaded = useSignFonts(fontSize + 'px ' + fontFamily);
  const { lines, size, width, height, baselines } = useMemo(() => {
    const ctx = document.createElement('canvas').getContext('2d')!;
    ctx.font = fontSize + 'px ' + fontFamily;
    const wrapAt = maxTextWidth / minimumSingleLineScale;
    const layout = streetSignLayout(
      name.toUpperCase(),
      maxTextWidth,
      fontSize,
      (text) => ctx.measureText(text).width,
      wrapAt,
    );
    ctx.font = layout.size + 'px ' + fontFamily;
    let y = verticalPadding;
    const baselines = layout.lines.map((line) => {
      const metrics = ctx.measureText(line);
      const baseline = y + metrics.actualBoundingBoxAscent;
      y = baseline + metrics.actualBoundingBoxDescent + lineGap;
      return baseline;
    });
    return {
      ...layout,
      width: Math.ceil(layout.width) + 2 * horizontalPadding,
      height: y - lineGap + verticalPadding,
      baselines,
    };
  }, [name, loaded]);
  return (
    <svg
      className="street-sign"
      viewBox={`0 0 ${width} ${height}`}
      style={{ width: (100 * width) / (maxTextWidth + 2 * horizontalPadding) + '%' }}
      role="img"
      aria-label={name}
    >
      <rect width={width} height={height} rx="9" fill="black" />
      <rect
        x="3"
        y="3"
        width={width - 6}
        height={height - 6}
        rx="6"
        fill="#00583d"
        stroke="white"
        strokeWidth="4"
      />
      {lines.map((line, i) => (
        <text
          key={i}
          x={width / 2}
          y={baselines[i]}
          textAnchor="middle"
          fontFamily={fontFamily}
          fontSize={size}
          fill="white"
        >
          {line}
        </text>
      ))}
    </svg>
  );
}
