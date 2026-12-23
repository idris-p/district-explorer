import { useSignFonts } from './useSignFonts';
import { useMemo } from 'react';
import { streetSignLayout } from './streetSignLayout';

const font = '"Bexley Kindersley", serif';
const padding = 12;
const logoWidth = 48;
const logoHeight = 28;
const logoGap = 6;
const available = 380 - 2 * padding;
const postcodeSize = 22;

export default function MertonStreetSign({
  name,
  postcode,
  borough = 'Merton',
}: {
  name: string;
  postcode: string;
  borough?: 'Merton' | 'Waltham Forest';
}) {
  const loaded = useSignFonts('36px ' + font);
  const hasLogo = borough === 'Merton';
  const code = hasLogo
    ? postcode
        .split(',')
        .map((value) => value.trim())
        .filter((value) => /^SW\d+$/i.test(value))
        .join(', ')
    : postcode === 'Unavailable'
      ? ''
      : postcode;
  const gap = code ? 6 : 0;
  const { lines, size, codeSize, width, logoX, codeX } = useMemo(() => {
    const ctx = document.createElement('canvas').getContext('2d')!;
    ctx.font = postcodeSize + 'px ' + font;
    const codeWidth = ctx.measureText(code).width;
    ctx.font = '36px ' + font;
    const measure = (text: string) => ctx.measureText(text).width;
    const emblemWidth = hasLogo ? logoWidth : 0;
    const textRoom = available - (hasLogo ? logoGap + logoWidth : 0);
    const wrapAt = borough === 'Waltham Forest' ? (available - gap) / 0.75 - codeWidth : available / 2;
    const { lines } = streetSignLayout(name.toUpperCase(), available, 36, measure, wrapAt);
    const widest = Math.max(...lines.map(measure));
    const single = lines.length === 1;
    const separateRow = single && hasLogo;
    const finalNameWidth = separateRow ? 0 : measure(lines[lines.length - 1]);
    const nameGap = separateRow ? 0 : gap;
    const emblemGap = hasLogo && (!single || code) ? logoGap : 0;
    const finalTextWidth = finalNameWidth + codeWidth;
    const scale = Math.min(
      1,
      available / Math.max(1, widest),
      (textRoom - nameGap) / Math.max(1, finalTextWidth),
    );
    const rowWidth = finalTextWidth * scale + nameGap + emblemGap + emblemWidth;
    const width = Math.ceil(Math.max(widest * scale, rowWidth)) + 2 * padding;
    const logoX =
      separateRow || !code ? width - padding - emblemWidth : padding + rowWidth - emblemWidth;
    const codeX = logoX - emblemGap - codeWidth * scale;
    return { lines, size: 36 * scale, codeSize: postcodeSize * scale, width, logoX, codeX };
  }, [name, code, gap, loaded, hasLogo, borough]);
  const lastBaseline = 40 + (lines.length - 1) * 38;
  const rowBaseline = hasLogo && lines.length === 1 ? lastBaseline + 8 + logoHeight : lastBaseline;
  const logoTop = rowBaseline - logoHeight;
  const height = rowBaseline + padding;
  return (
    <svg
      className="street-sign"
      viewBox={`0 0 ${width} ${height}`}
      style={{ width: (100 * width) / 380 + '%' }}
      role="img"
      aria-label={[name, code, borough].filter(Boolean).join(', ')}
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
        <text key={i} x={padding} y={40 + i * 38} fontFamily={font} fontSize={size} fill="black">
          {line}
        </text>
      ))}
      {code && (
        <text x={codeX} y={rowBaseline} fontFamily={font} fontSize={codeSize} fill="black">
          {code}
        </text>
      )}
      {hasLogo && (
        <image
          href="/icons/boroughs/merton.png"
          x={logoX}
          y={logoTop}
          width={logoWidth}
          height={logoHeight}
        />
      )}
    </svg>
  );
}
