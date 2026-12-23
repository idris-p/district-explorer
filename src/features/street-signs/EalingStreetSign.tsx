import { useSignFonts } from './useSignFonts';
import { useMemo } from 'react';

const font = '"Sign Gill Sans", sans-serif';
const inset = 10;
const textLeft = 22;
const maxTextWidth = 380 - textLeft - inset;

export default function EalingStreetSign({ name, postcode }: { name: string; postcode: string }) {
  const loaded = useSignFonts('700 36px ' + font);
  const code = postcode === 'Unavailable' ? '' : postcode;
  const { lines, size, width, codeSize } = useMemo(() => {
    const ctx = document.createElement('canvas').getContext('2d')!;
    const measure = (text: string) => ctx.measureText(text).width;
    ctx.font = '700 28px ' + font;
    const codeWidth = measure(code);
    const gap = code ? 10 : 0;
    const available = maxTextWidth - gap;
    ctx.font = '700 36px ' + font;
    // Fill from the last row so the postcode has room alongside the name.
    const words = name.trim().toUpperCase().split(/\s+/);
    const lines = [words.pop()!];
    let limit = available - codeWidth;
    while (words.length) {
      const word = words.pop()!;
      const candidate = word + ' ' + lines[0];
      if (measure(candidate) <= limit) {
        lines[0] = candidate;
      } else {
        lines.unshift(word);
        limit = maxTextWidth;
      }
    }
    const rowWidths = lines.map((line, i) => measure(line) + (i === lines.length - 1 ? codeWidth : 0));
    const scale = Math.min(
      1,
      ...rowWidths.map(
        (w, i) => (i === rowWidths.length - 1 ? available : maxTextWidth) / Math.max(1, w),
      ),
    );
    const width =
      textLeft +
      inset +
      Math.ceil(
        Math.max(22, ...rowWidths.map((w, i) => w * scale + (i === rowWidths.length - 1 ? gap : 0))),
      );
    return { lines, size: 36 * scale, width, codeSize: 28 * scale };
  }, [name, code, loaded]);
  const baseline = (i: number) => 22 + size * (0.85 + i);
  const lastBaseline = baseline(lines.length - 1);
  const height = Math.ceil(lastBaseline + 20);
  return (
    <svg
      className="street-sign"
      viewBox={`0 0 ${width} ${height}`}
      style={{ width: (100 * width) / 380 + '%' }}
      role="img"
      aria-label={[name, code, 'Ealing'].filter(Boolean).join(', ')}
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
        href="/icons/boroughs/ealing.png"
        x={inset}
        y="6"
        width="22"
        height="12"
        preserveAspectRatio="xMinYMid meet"
      />
      {lines.map((line, i) => (
        <text
          key={i}
          x={textLeft}
          y={baseline(i)}
          fontFamily={font}
          fontWeight="700"
          fontSize={size}
          fill="black"
        >
          {line}
        </text>
      ))}
      {code && (
        <text
          x={width - inset}
          y={lastBaseline}
          textAnchor="end"
          fontFamily={font}
          fontWeight="700"
          fontSize={codeSize}
          fill="#c00"
        >
          {code}
        </text>
      )}
    </svg>
  );
}
