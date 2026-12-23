import { useSignFonts } from './useSignFonts';
import { useMemo } from 'react';
import { streetSignLayout } from './streetSignLayout';

const font = '"Oxford Street", Arial, sans-serif';
const borough = 'CITY OF WESTMINSTER';
const red = '#c8102e';
const sideMargin = 20;

export default function WestminsterStreetSign({ name, postcode }: { name: string; postcode: string }) {
  const loaded = useSignFonts('38px ' + font);
  const code = postcode === 'Unavailable' ? '' : postcode;
  const { street, width, height, divider, firstBaseline, lastBaseline, captionBaseline, postcodeX } =
    useMemo(() => {
      const ctx = document.createElement('canvas').getContext('2d')!;
      const measure = (value: string) => ctx.measureText(value).width;
      ctx.font = '20px ' + font;
      const caption = ctx.measureText(borough);
      ctx.font = '38px ' + font;
      const codeWidth = measure(code);
      const gap = code ? 20 : 0;
      const available = 380 - 2 * sideMargin - gap;
      const nameWidth = Math.max(1, available - codeWidth);
      const street = streetSignLayout(name.toUpperCase(), nameWidth, 38, measure);
      const lastLine = street.lines[street.lines.length - 1];
      const widestName = Math.max(...street.lines.map(measure));
      const scale = Math.min(
        1,
        (380 - 2 * sideMargin) / Math.max(1, widestName),
        available / Math.max(1, measure(lastLine) + codeWidth),
      );
      const size = 38 * scale;
      ctx.font = size + 'px ' + font;
      const postcodeX = sideMargin + measure(lastLine) + gap;
      const contentWidth = Math.max(
        caption.width,
        ...street.lines.map(measure),
        postcodeX - sideMargin + measure(code),
      );
      const lastOffset = (street.lines.length - 1) * 39;
      const divider = 53 + lastOffset;
      const height = divider + 34;
      const rows = street.lines.map((line, i) =>
        ctx.measureText(i === street.lines.length - 1 ? line + ' ' + code : line),
      );
      const top = Math.min(...rows.map((row, i) => i * 39 - row.actualBoundingBoxAscent));
      const bottom = Math.max(...rows.map((row, i) => i * 39 + row.actualBoundingBoxDescent));
      const firstBaseline = (1 + divider - 0.75 - top - bottom) / 2;
      const captionBaseline =
        (divider +
          0.75 +
          height -
          1 +
          caption.actualBoundingBoxAscent -
          caption.actualBoundingBoxDescent) /
        2;
      return {
        street: { ...street, size },
        width: 2 * sideMargin + Math.ceil(contentWidth),
        height,
        divider,
        firstBaseline,
        lastBaseline: firstBaseline + lastOffset,
        captionBaseline,
        postcodeX,
      };
    }, [name, code, loaded]);
  return (
    <svg
      className="street-sign"
      viewBox={`0 0 ${width} ${height}`}
      style={{ width: (100 * width) / 380 + '%' }}
      role="img"
      aria-label={[name, code, borough].filter(Boolean).join(', ')}
    >
      <rect
        x=".5"
        y=".5"
        width={width - 1}
        height={height - 1}
        rx="8.5"
        fill="white"
        stroke="black"
        strokeWidth="1"
      />
      <g fontFamily={font}>
        {street.lines.map((line, i) => (
          <text key={i} x={sideMargin} y={firstBaseline + i * 39} fontSize={street.size} fill="black">
            {line}
          </text>
        ))}
        {code && (
          <text x={postcodeX} y={lastBaseline} fontSize={street.size} fill={red}>
            {code}
          </text>
        )}
        <path d={`M0 ${divider}H${width}`} stroke="black" strokeWidth="1.5" />
        <text x={sideMargin} y={captionBaseline} fontSize="20" fill={red}>
          {borough}
        </text>
      </g>
    </svg>
  );
}
