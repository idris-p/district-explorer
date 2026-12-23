import { useSignFonts } from './useSignFonts';
import { useMemo } from 'react';
import { streetSignLayout } from './streetSignLayout';

const font = '"Bexley Kindersley", serif';
const padding = 12;
const logoHeight = 42;
const logoWidth = (logoHeight * 510) / 730;
const textLeft = padding + logoWidth + 8;

export default function EnfieldStreetSign({ name, postcode }: { name: string; postcode: string }) {
  const loaded = useSignFonts('36px ' + font);
  const code = postcode === 'Unavailable' ? '' : postcode;
  const { lines, size, width, nameCenter } = useMemo(() => {
    const ctx = document.createElement('canvas').getContext('2d')!;
    ctx.font = '16px ' + font;
    const postcodeSpace = code ? ctx.measureText(code).width + 8 : 0;
    ctx.font = '36px ' + font;
    const availableWidth = Math.max(1, 380 - textLeft - padding - postcodeSpace);
    const layout = streetSignLayout(
      name.toUpperCase(),
      availableWidth,
      36,
      (text) => ctx.measureText(text).width,
    );
    const width = Math.ceil(textLeft + layout.width + postcodeSpace + padding);
    return { ...layout, width, nameCenter: textLeft + layout.width / 2 };
  }, [name, code, loaded]);
  const lastBaseline = 40 + (lines.length - 1) * 38;
  const height = lastBaseline + padding;
  return (
    <svg
      className="street-sign"
      viewBox={`0 0 ${width} ${height}`}
      style={{ width: (100 * width) / 380 + '%' }}
      role="img"
      aria-label={[name, code, 'Enfield'].filter(Boolean).join(', ')}
      fontFamily={font}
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
      <image
        href="/icons/boroughs/enfield.png"
        x={padding}
        y={(height - logoHeight) / 2}
        width={logoWidth}
        height={logoHeight}
      />
      {lines.map((line, i) => (
        <text key={i} x={nameCenter} y={40 + i * 38} textAnchor="middle" fontSize={size} fill="black">
          {line}
        </text>
      ))}
      {code && (
        <text x={width - padding} y={lastBaseline} textAnchor="end" fontSize="16" fill="#c8102e">
          {code}
        </text>
      )}
    </svg>
  );
}
