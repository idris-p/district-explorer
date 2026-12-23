import { useSignFonts } from './useSignFonts';
import { useMemo } from 'react';
import { streetSignLayout } from './streetSignLayout';

const font = '"Sign Frutiger", Arial, sans-serif';
const borough = 'London Borough of Lewisham';
const blue = '#004dff';

export default function LewishamStreetSign({ name, postcode }: { name: string; postcode: string }) {
  const loaded = useSignFonts('bold 36px ' + font);
  const { lines, size, codes, width, height, baseline } = useMemo(() => {
    const ctx = document.createElement('canvas').getContext('2d')!;
    const measure = (text: string) => ctx.measureText(text).width;
    const codes = postcode === 'Unavailable' ? [] : postcode.split(', ');
    ctx.font = 'bold 16px ' + font;
    const captionWidth = measure(borough);
    const codeSpace = codes.length ? measure(codes.join(', ')) + 12 : 0;
    ctx.font = 'bold 36px ' + font;
    const street = streetSignLayout(
      name.toUpperCase(),
      348,
      36,
      measure,
      Math.min(348, captionWidth + codeSpace),
    );
    const width = Math.ceil(32 + Math.max(captionWidth + codeSpace, street.width));
    const extra = (street.lines.length - 1) * 38;
    const baseline = 42 + extra;
    return { ...street, codes, width, height: baseline + 40, baseline };
  }, [name, postcode, loaded]);
  return (
    <svg
      className="street-sign"
      viewBox={`0 0 ${width} ${height}`}
      style={{ width: (100 * width) / 380 + '%' }}
      role="img"
      aria-label={[name, borough, ...codes].join(', ')}
      fontFamily={font}
      fontWeight="bold"
    >
      <title>{[name, borough, ...codes].join(', ')}</title>
      <rect
        x="3"
        y="3"
        width={width - 6}
        height={height - 6}
        rx="10"
        fill="#fff"
        stroke="#000"
        strokeWidth="6"
      />
      {lines.map((line, i) => (
        <text
          key={i}
          x={lines.length === 1 ? width / 2 : 16}
          textAnchor={lines.length === 1 ? 'middle' : 'start'}
          y={baseline - (lines.length - 1 - i) * 38}
          fontSize={size}
          fill="#000"
        >
          {line}
        </text>
      ))}
      {codes.length > 0 && (
        <text x={width - 16} y={height - 14} textAnchor="end" fontSize="16" fill={blue}>
          {codes.join(', ')}
        </text>
      )}
      <text x="16" y={height - 14} fontSize="16" fill={blue}>
        {borough}
      </text>
    </svg>
  );
}
