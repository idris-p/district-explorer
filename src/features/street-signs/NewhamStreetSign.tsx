import { useSignFonts } from './useSignFonts';
import { useMemo } from 'react';
import { streetSignLayout } from './streetSignLayout';

const kindersley = '"Bexley Kindersley", serif';
const arial = '"Sign Arial", Arial, sans-serif';
const borough = 'London Borough of Newham';
const red = '#cd0707';
const textLeft = 58;
const padding = 20;
const available = 380 - textLeft - padding;
const firstBaseline = 61;

export default function NewhamStreetSign({ name, postcode }: { name: string; postcode: string }) {
  const loaded = useSignFonts('36px ' + kindersley, 'bold 11px ' + arial);
  const code = postcode === 'Unavailable' ? '' : postcode;
  const { lines, scale, width, headingBaseline } = useMemo(() => {
    const ctx = document.createElement('canvas').getContext('2d')!;
    const measure = (value: string) => ctx.measureText(value).width;
    ctx.font = 'bold 11px ' + arial;
    const heading = ctx.measureText(borough);
    ctx.font = '20px ' + kindersley;
    const codeWidth = measure(code);
    const gap = code ? 8 : 0;
    ctx.font = '36px ' + kindersley;
    const room = Math.max(1, available - codeWidth - gap);
    const { lines } = streetSignLayout(name.toUpperCase(), room, 36, measure, room);
    const widest = Math.max(...lines.map(measure));
    const lastRow = measure(lines[lines.length - 1]) + codeWidth;
    const scale = Math.min(1, available / Math.max(1, widest), (available - gap) / Math.max(1, lastRow));
    const width =
      textLeft + padding + Math.ceil(Math.max(heading.width, widest * scale, lastRow * scale + gap));
    ctx.font = 36 * scale + 'px ' + kindersley;
    const roadTop = firstBaseline - ctx.measureText(lines[0]).actualBoundingBoxAscent;
    const headingBaseline =
      (2 + roadTop + heading.actualBoundingBoxAscent - heading.actualBoundingBoxDescent) / 2;
    return { lines, scale, width, headingBaseline };
  }, [name, code, loaded]);
  const height = 80 + (lines.length - 1) * 37;
  return (
    <svg
      className="street-sign"
      viewBox={`0 0 ${width} ${height}`}
      style={{ width: `min(100%, ${(105 * width) / 380}%)` }}
      role="img"
      aria-label={[name, code, borough].filter(Boolean).join(', ')}
    >
      <rect
        x="1"
        y="1"
        width={width - 2}
        height={height - 2}
        rx="4"
        fill="white"
        stroke="black"
        strokeWidth="2"
      />
      <image href="/icons/boroughs/newham_coa.svg" x="6" y={(height - 46) / 2} width="44" height="46" />
      <text
        x={textLeft}
        y={headingBaseline}
        fontFamily={arial}
        fontWeight="bold"
        fontSize="11"
        fill={red}
      >
        {borough}
      </text>
      {lines.map((line, i) => (
        <text
          key={i}
          x={textLeft}
          y={firstBaseline + i * 37}
          fontFamily={kindersley}
          fontSize={36 * scale}
          fill="black"
        >
          {line}
        </text>
      ))}
      {code && (
        <text
          x={width - padding}
          y={firstBaseline + (lines.length - 1) * 37}
          textAnchor="end"
          fontFamily={kindersley}
          fontSize={20 * scale}
          fill={red}
        >
          {code}
        </text>
      )}
    </svg>
  );
}
