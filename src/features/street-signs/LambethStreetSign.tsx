import { useSignFonts } from './useSignFonts';
import { useMemo } from 'react';
import { streetSignLayout } from './streetSignLayout';

const streetFont = '"Sign Albertus", serif';
const headingFont = '"Sign Arial Narrow", Arial, sans-serif';
const postcodeFont = '"Sign Gill Sans", sans-serif';
const borough = 'London Borough of Lambeth';
const red = '#cd0707';

export default function LambethStreetSign({ name, postcode }: { name: string; postcode: string }) {
  const loaded = useSignFonts(
    '38px ' + streetFont,
    'bold 13px ' + headingFont,
    '500 18px ' + postcodeFont,
  );
  const code = postcode === 'Unavailable' ? '' : postcode.toUpperCase();
  const { street, width } = useMemo(() => {
    const ctx = document.createElement('canvas').getContext('2d')!;
    ctx.font = '38px ' + streetFont;
    const street = streetSignLayout(
      name.toUpperCase(),
      352,
      38,
      (text) => ctx.measureText(text).width,
      352,
    );
    ctx.font = 'bold 13px ' + headingFont;
    const headingWidth = ctx.measureText(borough).width + 34;
    ctx.font = '500 18px ' + postcodeFont;
    const width = 28 + Math.ceil(Math.max(headingWidth, street.width, ctx.measureText(code).width));
    return { street, width };
  }, [name, code, loaded]);
  const lastBaseline = 68 + (street.lines.length - 1) * 40;
  const height = lastBaseline + (code ? 32 : 14);
  return (
    <svg
      className="street-sign"
      viewBox={`0 0 ${width} ${height}`}
      style={{ width: (100 * width) / 380 + '%', maxWidth: '100%' }}
      role="img"
      aria-label={[name, borough, code].filter(Boolean).join(', ')}
    >
      <rect
        x="2"
        y="2"
        width={width - 4}
        height={height - 4}
        rx="8"
        fill="white"
        stroke="black"
        strokeWidth="4"
      />
      <text x="14" y="25" fontFamily={headingFont} fontWeight="bold" fontSize="13" fill={red}>
        {borough}
      </text>
      <image href="/icons/boroughs/lambeth_coa.svg" x={width - 36} y="8" width="22" height="23" />
      {street.lines.map((line, i) => (
        <text
          key={i}
          x="14"
          y={68 + i * 40}
          textAnchor="start"
          fontFamily={streetFont}
          fontSize={street.size}
          fill="black"
        >
          {line}
        </text>
      ))}
      {code && (
        <text
          x={width - 14}
          y={height - 11}
          textAnchor="end"
          fontFamily={postcodeFont}
          fontSize="18"
          fontWeight="500"
          fill={red}
        >
          {code}
        </text>
      )}
    </svg>
  );
}
