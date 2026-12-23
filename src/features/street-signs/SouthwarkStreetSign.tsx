import { useSignFonts } from './useSignFonts';
import { useMemo } from 'react';

const arial = '"Sign Arial", Arial, sans-serif';
const narrow = '"Sign Arial Narrow", "Arial Narrow", Arial, sans-serif';
const borough = 'LONDON BOROUGH OF SOUTHWARK';
const red = '#c8102e';
const padding = 12;

export default function SouthwarkStreetSign({ name, postcode }: { name: string; postcode: string }) {
  const loaded = useSignFonts('bold 34px ' + arial, 'bold 34px ' + narrow);
  const street = name.toUpperCase();
  const code = postcode === 'Unavailable' ? '' : postcode.toUpperCase();
  const { width, font, size, streetCentre } = useMemo(() => {
    const ctx = document.createElement('canvas').getContext('2d')!;
    ctx.font = 'bold 14px ' + arial;
    const captionWidth = ctx.measureText(borough).width;
    ctx.font = 'bold 17px ' + arial;
    const codeSpace = code ? ctx.measureText(code).width + 8 : 0;
    const available = 380 - 2 * padding - codeSpace;
    ctx.font = 'bold 34px ' + arial;
    const font = ctx.measureText(street).width > available ? narrow : arial;
    ctx.font = 'bold 34px ' + font;
    const measured = ctx.measureText(street).width;
    const size = 34 * Math.min(1, available / Math.max(1, measured));
    const width = Math.ceil(2 * padding + Math.max(captionWidth, (measured * size) / 34 + codeSpace));
    return { width, font, size, streetCentre: (width - codeSpace) / 2 };
  }, [street, code, loaded]);
  return (
    <svg
      className="street-sign"
      viewBox={`0 0 ${width} 75`}
      style={{ width: (100 * width) / 380 + '%' }}
      role="img"
      aria-label={[street, code, borough].filter(Boolean).join(', ')}
    >
      <rect
        x="3"
        y="3"
        width={width - 6}
        height="69"
        rx="8"
        fill="white"
        stroke="black"
        strokeWidth="6"
      />
      <g fontFamily={arial} fontWeight="bold">
        <text x={streetCentre} y="39" textAnchor="middle" fontFamily={font} fontSize={size} fill="black">
          {street}
        </text>
        {code && (
          <text x={width - padding} y="39" textAnchor="end" fontSize="17" fill={red}>
            {code}
          </text>
        )}
        <text x={width / 2} y="62" textAnchor="middle" fontSize="14" fill={red}>
          {borough}
        </text>
      </g>
    </svg>
  );
}
