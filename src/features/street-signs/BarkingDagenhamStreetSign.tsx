import { useSignFonts } from './useSignFonts';
import { useMemo } from 'react';
import { streetSignLayout } from './streetSignLayout';

const heading = 'THE LONDON BOROUGH OF BARKING & DAGENHAM';
const transport = '"Sign Transport", sans-serif';
const headingSize = 10;
const times = '"Times New Roman", Times, serif';
const padding = 12;

export default function BarkingDagenhamStreetSign({ name }: { name: string }) {
  const loaded = useSignFonts(headingSize + 'px ' + transport, '400 36px ' + times);
  const { lines, size, width } = useMemo(() => {
    const ctx = document.createElement('canvas').getContext('2d')!;
    ctx.font = '400 36px ' + times;
    const layout = streetSignLayout(
      name.toUpperCase(),
      380 - 2 * padding,
      36,
      (text) => ctx.measureText(text).width,
    );
    ctx.font = headingSize + 'px ' + transport;
    return {
      ...layout,
      width: Math.ceil(Math.max(layout.width, ctx.measureText(heading).width)) + 2 * padding,
    };
  }, [name, loaded]);
  const firstStreetBaseline = 50;
  const height = firstStreetBaseline + (lines.length - 1) * 38 + 10;
  return (
    <svg
      className="street-sign"
      viewBox={`0 0 ${width} ${height}`}
      style={{ width: (100 * width) / 380 + '%' }}
      role="img"
      aria-label={name + ', Barking and Dagenham'}
      textAnchor="middle"
    >
      <rect
        x="2.5"
        y="2.5"
        width={width - 5}
        height={height - 5}
        rx="5"
        fill="white"
        stroke="black"
        strokeWidth="5"
      />
      <text x={width / 2} y="19" fontFamily={transport} fontSize={headingSize} fill="#c8102e">
        {heading}
      </text>
      {lines.map((line, i) => (
        <text
          key={i}
          x={width / 2}
          y={firstStreetBaseline + i * 38}
          fontFamily={times}
          fontWeight="400"
          fontSize={size}
          fill="black"
        >
          {line}
        </text>
      ))}
    </svg>
  );
}
