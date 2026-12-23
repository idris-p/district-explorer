import { useSignFonts } from './useSignFonts';
import { streetSignLayout } from './streetSignLayout';

const font = '"Sign Times New Roman", serif';
const heading = 'LONDON BOROUGH OF HAMMERSMITH & FULHAM';
const headingFont = '"Sign Helvetica", Helvetica, Arial, sans-serif';
const headingSize = 17;
const inset = 12;
const streetSize = 36;
const available = 380 - 2 * inset;

export default function HammersmithFulhamStreetSign({
  name,
  postcode,
}: {
  name: string;
  postcode: string;
}) {
  useSignFonts('bold ' + streetSize + 'px ' + font, headingSize + 'px ' + headingFont);

  const code = postcode === 'Unavailable' ? '' : postcode.toUpperCase().replace(/\./g, '');
  const ctx = document.createElement('canvas').getContext('2d')!;
  const measure = (text: string) => ctx.measureText(text).width;
  ctx.font = headingSize + 'px ' + headingFont;
  const headingWidth = measure(heading);
  ctx.font = 'bold ' + streetSize + 'px ' + font;
  const codeWidth = measure(code);
  const { lines } = streetSignLayout(name.toUpperCase(), available, streetSize, measure, available);
  const inlineCode = Boolean(code) && lines.length > 1;
  const gap = inlineCode ? 7 : 0;
  const lastWidth = measure(lines[lines.length - 1]) + (inlineCode ? codeWidth : 0);
  const widest = Math.max(codeWidth, ...lines.map(measure));
  const scale = Math.min(1, available / Math.max(1, widest), (available - gap) / Math.max(1, lastWidth));
  const width =
    2 * inset +
    Math.ceil(Math.max(Math.min(available, headingWidth), widest * scale, lastWidth * scale + gap));
  const baseline = (index: number) => 32 + (30 + index * 38) * scale;
  const lastBaseline = baseline(lines.length - 1);
  const postcodeBaseline = lastBaseline + (code && !inlineCode ? 38 * scale : 0);
  const height = postcodeBaseline + 16;

  return (
    <svg
      className="street-sign"
      viewBox={`0 0 ${width} ${height}`}
      style={{ width: (100 * width) / 380 + '%' }}
      role="img"
      aria-label={[name, postcode === 'Unavailable' ? '' : postcode, heading].filter(Boolean).join(', ')}
    >
      <rect
        x="2.5"
        y="2.5"
        width={width - 5}
        height={height - 5}
        rx="5"
        fill="white"
        stroke="black"
        strokeWidth="5"
      />
      <g fontFamily={font}>
        <text
          fontFamily={headingFont}
          x={width / 2}
          y="23"
          textAnchor="middle"
          fontSize={headingSize * Math.min(1, available / headingWidth)}
          fill="#c8102e"
        >
          {heading}
        </text>
        {lines.map((line, index) => (
          <text
            key={index}
            x={width / 2}
            y={baseline(index)}
            textAnchor="middle"
            fontWeight="bold"
            fontSize={streetSize * scale}
            fill="black"
          >
            {line}
            {inlineCode && index === lines.length - 1 && (
              <tspan dx={gap} fill="#c8102e">
                {code}
              </tspan>
            )}
          </text>
        ))}
        {code && !inlineCode && (
          <text
            x={width / 2}
            y={postcodeBaseline}
            textAnchor="middle"
            fontWeight="bold"
            fontSize={streetSize * scale}
            fill="#c8102e"
          >
            {code}
          </text>
        )}
      </g>
    </svg>
  );
}
