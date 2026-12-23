import { useSignFonts } from './useSignFonts';
import { useMemo } from 'react';

const font = '"Harrow Kindersley", serif';
const left = 92;
const padding = 18;
const maxWidth = 380 - left - padding;
const purple = '#482e85';

export default function HarrowStreetSign({ name, postcode }: { name: string; postcode: string }) {
  const loaded = useSignFonts('bold 32px ' + font);
  const code = postcode === 'Unavailable' ? '' : postcode;
  const { lines, size, codeSize, width, rows } = useMemo(() => {
    const ctx = document.createElement('canvas').getContext('2d')!;
    ctx.font = 'bold 32px ' + font;
    const measure = (text: string) => ctx.measureText(text).width;
    const codeWidth = measure(code);
    const scale = Math.min(0.6, 80 / Math.max(1, codeWidth));
    const words = name.toUpperCase().trim().split(/\s+/);
    function layout(lines: string[]) {
      const widths = lines.map(measure);
      const widest = Math.max(1, ...widths);
      const space = widest - widths[widths.length - 1] - 10;
      const separate = !!code && space < codeWidth * scale * 0.8;
      const rows = lines.length + Number(separate);
      const factor = Math.min(1, maxWidth / widest, 2 / rows);
      const room = separate ? widest : space;
      const codeSize = code ? 32 * factor * Math.min(scale, room / codeWidth) : 0;
      return {
        lines,
        rows,
        size: 32 * factor,
        codeSize,
        width: left + Math.ceil(widest * factor) + padding,
        separate,
      };
    }
    const options = [layout([words.join(' ')])];
    for (let i = 1; i < words.length; i++) {
      options.push(layout([words.slice(0, i).join(' '), words.slice(i).join(' ')]));
    }
    // Prefer full-size lettering, then a shared last row and a compact frame.
    return options.sort(
      (a, b) =>
        b.size - a.size ||
        Number(a.separate) - Number(b.separate) ||
        a.rows - b.rows ||
        a.width - b.width,
    )[0];
  }, [name, code, loaded]);
  const baseline = (i: number) => 44 + size * (i - (rows - 1) / 2 + 0.36);
  return (
    <svg
      className="street-sign"
      viewBox={`0 0 ${width} 88`}
      style={{ width: (100 * width) / 380 + '%' }}
      role="img"
      aria-label={[name, code, 'Harrow'].filter(Boolean).join(', ')}
      fontFamily={font}
      fontWeight="bold"
    >
      <rect x=".5" y=".5" width={width - 1} height="87" rx="8.5" fill="white" stroke="black" />
      <rect
        x="7"
        y="7"
        width={width - 14}
        height="74"
        rx="3"
        fill="white"
        stroke="black"
        strokeWidth="2"
      />
      <rect x="7" y="7" width="74" height="74" rx="2" fill="black" />
      <image href="/icons/boroughs/harrow.png" x="11" y="11" width="66" height="66" />
      {lines.map((line, i) => (
        <text key={i} x={left} y={baseline(i)} fontSize={size} fill="black">
          {line}
        </text>
      ))}
      {code && (
        <text
          x={width - padding}
          y={baseline(rows - 1)}
          textAnchor="end"
          fontSize={codeSize}
          fill={purple}
        >
          {code}
        </text>
      )}
    </svg>
  );
}
