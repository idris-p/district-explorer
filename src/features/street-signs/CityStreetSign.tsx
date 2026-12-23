import { useSignFonts } from './useSignFonts';
import { useMemo } from 'react';

const font = '"Sign Albertus", serif';
const fontSize = 29;
const textMargin = 14;
const crestPadding = 4;
const crestInset = 6 + crestPadding;
const crestHeight = 104 - 2 * crestInset;
const crestWidth = (crestHeight * 1248) / 1235;
const dividerX = crestInset + crestWidth + crestPadding + 0.75;
const textLeft = dividerX + 0.75 + textMargin;
const rightPadding = 6 + textMargin;
const available = 380 - textLeft - rightPadding;

export default function CityStreetSign({ name, postcode }: { name: string; postcode: string }) {
  const loaded = useSignFonts(fontSize + 'px ' + font);
  const code = postcode === 'Unavailable' ? '' : postcode.toUpperCase();
  const { first, second, size, width } = useMemo(() => {
    const ctx = document.createElement('canvas').getContext('2d')!;
    ctx.font = fontSize + 'px ' + font;
    const measure = (value: string) => ctx.measureText(value).width;
    const words = name.trim().toUpperCase().split(/\s+/);
    const codeWidth = measure(code);
    let first = words.join(' '),
      second = '';
    let span = Math.max(measure(first), codeWidth);
    if (measure(first) > available) {
      for (let i = 1; i < words.length; i++) {
        const a = words.slice(0, i).join(' '),
          b = words.slice(i).join(' ');
        const candidate = Math.max(measure(a), measure(b) + (code ? 10 : 0) + codeWidth);
        if (candidate < span) {
          first = a;
          second = b;
          span = candidate;
        }
      }
    }
    const scale = Math.min(1, available / Math.max(1, span));
    return {
      first,
      second,
      size: fontSize * scale,
      width: textLeft + Math.ceil(span * scale) + rightPadding,
    };
  }, [name, code, loaded]);
  return (
    <svg
      className="street-sign"
      viewBox={`0 0 ${width} 104`}
      style={{ width: (100 * width) / 380 + '%' }}
      role="img"
      aria-label={[name, 'City of London', code].filter(Boolean).join(', ')}
    >
      <rect width={width} height="104" fill="white" />
      <image
        href="/icons/boroughs/city_coa.jpeg"
        x={crestInset}
        y={crestInset}
        width={crestWidth}
        height={crestHeight}
      />
      <line x1={dividerX} x2={dividerX} y1="0" y2="104" stroke="black" strokeWidth="1.5" />
      <g fontFamily={font} fontSize={size}>
        <text x={textLeft} y="44" fill="black">
          {first}
        </text>
        {second && (
          <text x={textLeft} y="85" fill="black">
            {second}
          </text>
        )}
        {code && (
          <text x={width - rightPadding} y="85" textAnchor="end" fill="#c8102e">
            {code}
          </text>
        )}
      </g>
      <rect x="3" y="3" width={width - 6} height="98" fill="none" stroke="black" strokeWidth="6" />
    </svg>
  );
}
