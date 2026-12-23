import { useSignFonts } from './useSignFonts';
import { useMemo } from 'react';
import { streetSignLayout } from './streetSignLayout';

const font = '"Sign Transport", sans-serif';
const borough = 'London Borough of Hackney';
const red = '#c8102e';
const padding = 14;
const postcodeFontSize = 23;
const available = 380 - 2 * padding;

export default function HackneyStreetSign({ name, postcode }: { name: string; postcode: string }) {
  const loaded = useSignFonts('38px ' + font);
  const code = postcode === 'Unavailable' ? '' : postcode;
  const { lines, size, width, postcodeSize, postcodeLift, postcodeX, topOffset } = useMemo(() => {
    const ctx = document.createElement('canvas').getContext('2d')!;
    const measure = (value: string) => ctx.measureText(value).width;
    ctx.font = '14px ' + font;
    const heading = ctx.measureText(borough);
    ctx.font = '38px ' + font;
    const { lines } = streetSignLayout(name, available, 38, measure, 0);
    const lastWidth = measure(lines[lines.length - 1]);
    const widest = Math.max(...lines.map(measure));
    ctx.font = postcodeFontSize + 'px ' + font;
    const gap = code ? 7 : 0;
    const finalRow = lastWidth + measure(code);
    const scale = Math.min(
      1,
      available / Math.max(1, widest),
      (available - gap) / Math.max(1, finalRow),
    );
    const width =
      2 * padding + Math.ceil(Math.max(heading.width, widest * scale, finalRow * scale + gap));
    const size = 38 * scale;
    ctx.font = size + 'px ' + font;
    const streetDescent = ctx.measureText(lines[lines.length - 1]).actualBoundingBoxDescent;
    const postcodeSize = postcodeFontSize * scale;
    const postcodeLift = 2 * scale;
    ctx.font = postcodeSize + 'px ' + font;
    const bottomMargin =
      15 -
      Math.max(
        streetDescent,
        code ? ctx.measureText(code).actualBoundingBoxDescent - postcodeLift : streetDescent,
      );
    const topOffset = bottomMargin - (22 - heading.actualBoundingBoxAscent);
    return {
      lines,
      size,
      width,
      postcodeSize,
      postcodeLift,
      postcodeX: padding + lastWidth * scale + gap,
      topOffset,
    };
  }, [name, code, loaded]);
  const lastBaseline = 62 + (lines.length - 1) * 40;
  const height = lastBaseline + 15 + topOffset;
  return (
    <svg
      className="street-sign"
      viewBox={`0 0 ${width} ${height}`}
      style={{ width: (100 * width) / 380 + '%' }}
      role="img"
      aria-label={[name, code, borough].filter(Boolean).join(', ')}
    >
      <rect
        x="2"
        y="2"
        width={width - 4}
        height={height - 4}
        rx="9"
        fill="white"
        stroke="black"
        strokeWidth="4"
      />
      <g fontFamily={font} transform={`translate(0 ${topOffset})`}>
        <text x={width / 2} y="22" textAnchor="middle" fontSize="14" fill={red}>
          {borough}
        </text>
        {lines.map((line, i) => (
          <text key={i} x={padding} y={62 + i * 40} fontSize={size} fill="black">
            {line}
            {code && i === lines.length - 1 && (
              <tspan x={postcodeX} dy={-postcodeLift} fontSize={postcodeSize} fill={red}>
                {code}
              </tspan>
            )}
          </text>
        ))}
      </g>
    </svg>
  );
}
