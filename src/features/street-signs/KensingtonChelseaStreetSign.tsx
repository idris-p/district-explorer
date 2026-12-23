import { useSignFonts } from './useSignFonts';
import { streetSignLayout } from './streetSignLayout';

const font = '"Bexley Kindersley", serif';
const heading = ['The Royal Borough of Kensington', 'and Chelsea'];
const headingFont = '"Canterbury", serif';
const headingSize = 22;
const inset = 12;
const postcodeSize = 26;
const available = 380 - 2 * inset;

export default function KensingtonChelseaStreetSign({
  name,
  postcode,
}: {
  name: string;
  postcode: string;
}) {
  useSignFonts('36px ' + font, headingSize + 'px ' + headingFont);

  const code =
    postcode === 'Unavailable'
      ? ''
      : postcode
          .toUpperCase()
          .split(',')
          .map((district) => (district.trim().match(/\d+|[^\d]/g) ?? []).join('.'))
          .join(', ');
  const ctx = document.createElement('canvas').getContext('2d')!;
  const measure = (text: string) => ctx.measureText(text).width;
  ctx.font = headingSize + 'px ' + headingFont;
  const headingWidth = Math.max(...heading.map(measure));
  ctx.font = postcodeSize + 'px ' + font;
  const codeWidth = measure(code);
  const gap = code ? 7 : 0;
  ctx.font = '36px ' + font;
  const { lines } = streetSignLayout(
    name.toUpperCase(),
    available,
    36,
    measure,
    available - codeWidth - gap,
  );
  const lastWidth = measure(lines[lines.length - 1]) + codeWidth;
  const widest = Math.max(...lines.map(measure));
  const scale = Math.min(1, available / Math.max(1, widest), (available - gap) / Math.max(1, lastWidth));
  const width = 2 * inset + Math.ceil(Math.max(headingWidth, widest * scale, lastWidth * scale + gap));
  const baseline = (index: number) => 62 + (30 + index * 38) * scale;
  const lastBaseline = baseline(lines.length - 1);
  const height = lastBaseline + 16;

  return (
    <svg
      className="street-sign"
      viewBox={`0 0 ${width} ${height}`}
      style={{ width: (100 * width) / 380 + '%' }}
      role="img"
      aria-label={[name, postcode === 'Unavailable' ? '' : postcode, heading.join(' ')]
        .filter(Boolean)
        .join(', ')}
    >
      <rect
        x="2"
        y="2"
        width={width - 4}
        height={height - 4}
        rx="5"
        fill="white"
        stroke="black"
        strokeWidth="4"
      />
      {[
        'translate(3 3)',
        `translate(${width - 3} 3) rotate(90)`,
        `translate(${width - 3} ${height - 3}) rotate(180)`,
        `translate(3 ${height - 3}) rotate(270)`,
      ].map((transform) => (
        <g key={transform} transform={transform} fill="black">
          <path d="M0 0 h11 a11 11 0 0 1 -11 11 Z" />
          <rect x="10" y="0" width="3" height="3" />
          <rect x="0" y="10" width="3" height="3" />
        </g>
      ))}

      <g fontFamily={font}>
        {heading.map((line, index) => (
          <text
            key={line}
            fontFamily={headingFont}
            x={width / 2}
            y={29 + index * 23}
            textAnchor="middle"
            fontSize={headingSize}
            fill="#c8102e"
          >
            {line}
          </text>
        ))}
        {lines.map((line, index) => (
          <text
            key={index}
            x={width / 2}
            y={baseline(index)}
            textAnchor="middle"
            fontSize={36 * scale}
            fill="black"
          >
            {line}
            {code && index === lines.length - 1 && (
              <tspan dx={gap} fontSize={postcodeSize * scale} fill="#c8102e">
                {code}
              </tspan>
            )}
          </text>
        ))}
      </g>
    </svg>
  );
}
