import { useSignFonts } from './useSignFonts';
import { useMemo } from 'react';
import { streetSignLayout } from './streetSignLayout';

const font = '"Sign Transport", sans-serif';
const heading = 'LONDON BOROUGH OF HARINGEY';
const padding = 20;
const headingPadding = 12;

export default function HaringeyStreetSign({ name, postcode }: { name: string; postcode: string }) {
  const loaded = useSignFonts('36px ' + font);
  const code = postcode === 'Unavailable' ? '' : postcode;
  const { lines, size, width, postcodeFits } = useMemo(() => {
    const ctx = document.createElement('canvas').getContext('2d')!;
    ctx.font = '36px ' + font;
    const layout = streetSignLayout(
      name.toUpperCase(),
      380 - 2 * padding,
      36,
      (text) => ctx.measureText(text).width,
    );
    ctx.font = '11px ' + font;
    const headingWidth = ctx.measureText(heading).width;
    ctx.font = '18px ' + font;
    const postcodeWidth = ctx.measureText(code).width;
    const contentWidth = Math.max(layout.width, postcodeWidth) + 2 * padding;
    const width = Math.ceil(Math.max(contentWidth, headingWidth + 2 * headingPadding));
    ctx.font = layout.size + 'px ' + font;
    const lastLineWidth = ctx.measureText(layout.lines[layout.lines.length - 1]).width;
    const postcodeFits = lastLineWidth + 10 + postcodeWidth <= width - 2 * padding;
    return { ...layout, width, postcodeFits };
  }, [name, code, loaded]);
  const lastBaseline = 56 + (lines.length - 1) * 38;
  const bottomBaseline = lastBaseline + (code && !postcodeFits ? 23 : 0);
  const height = bottomBaseline + 6;
  return (
    <svg
      className="street-sign"
      viewBox={`0 0 ${width} ${height}`}
      style={{ width: (100 * width) / 380 + '%' }}
      role="img"
      aria-label={[name, code, 'Haringey'].filter(Boolean).join(', ')}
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
      <text x={width / 2} y="18" textAnchor="middle" fontSize="11">
        {heading}
      </text>
      {lines.map((line, i) => (
        <text key={i} x={padding} y={56 + i * 38} fontSize={size}>
          {line}
        </text>
      ))}
      {code && (
        <text x={width - padding} y={bottomBaseline} textAnchor="end" fontSize="18" fill="#c8102e">
          {code}
        </text>
      )}
    </svg>
  );
}
