import { useSignFonts } from './useSignFonts';
import { useMemo } from 'react';
import { streetSignLayout } from './streetSignLayout';

const font = '"Sign Arial", Arial, sans-serif';
const transport = '"Sign Transport", sans-serif';
const padding = 12;
const cornerInset = 6;
const logoHeight = 16;
const logoWidth = (logoHeight * 487) / 548;

export default function RedbridgeStreetSign({ name, postcode }: { name: string; postcode: string }) {
  const loaded = useSignFonts('36px ' + font, '9px ' + transport);
  const code = postcode === 'Unavailable' ? '' : postcode;
  const { lines, size, width } = useMemo(() => {
    const ctx = document.createElement('canvas').getContext('2d')!;
    ctx.font = '36px ' + font;
    const layout = streetSignLayout(
      name.toUpperCase(),
      380 - 2 * padding,
      36,
      (text) => ctx.measureText(text).width,
    );
    ctx.font = '9px ' + transport;
    const width = Math.ceil(
      Math.max(
        layout.width + 2 * padding,
        ctx.measureText(code).width + 2 * cornerInset,
        logoWidth + 2 * cornerInset,
      ),
    );
    return { ...layout, width };
  }, [name, code, loaded]);
  const firstBaseline = 46;
  const height = firstBaseline + (lines.length - 1) * 38 + 25;
  return (
    <svg
      className="street-sign"
      viewBox={`0 0 ${width} ${height}`}
      style={{ width: (100 * width) / 380 + '%' }}
      role="img"
      aria-label={[name, code, 'Redbridge'].filter(Boolean).join(', ')}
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
      {code && (
        <text
          x={width - cornerInset}
          y="14"
          textAnchor="end"
          fontFamily={transport}
          fontSize="9"
          fill="black"
        >
          {code}
        </text>
      )}
      {lines.map((line, i) => (
        <text
          key={i}
          x={width / 2}
          y={firstBaseline + i * 38}
          textAnchor="middle"
          fontFamily={font}
          fontWeight="400"
          fontSize={size}
          fill="black"
        >
          {line}
        </text>
      ))}
      <image
        href="/icons/boroughs/redbridge.png"
        x={width - cornerInset - logoWidth}
        y={height - cornerInset - logoHeight}
        width={logoWidth}
        height={logoHeight}
      />
    </svg>
  );
}
