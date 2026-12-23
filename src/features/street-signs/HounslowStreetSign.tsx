import { useSignFonts } from './useSignFonts';
import { useMemo } from 'react';
import { streetSignLayout } from './streetSignLayout';

const font = '"Sign Frutiger", Arial, sans-serif';
const width = 380,
  inset = 14,
  maxWidth = width - 2 * inset,
  streetSize = 36,
  localitySize = 13;
const logoWidth = 80,
  logoHeight = 18;

export default function HounslowStreetSign({
  name,
  locality = '',
}: {
  name: string;
  locality?: string;
}) {
  const loaded = useSignFonts('bold 36px ' + font);
  const place = locality.toUpperCase();
  const { lines, size, baselines, height, placeSize } = useMemo(() => {
    const ctx = document.createElement('canvas').getContext('2d')!;
    const measure = (text: string) => ctx.measureText(text).width;
    ctx.font = 'bold ' + streetSize + 'px ' + font;
    // Keep a single line down to 24 units before wrapping at a word boundary.
    const street = streetSignLayout(
      name.toUpperCase(),
      maxWidth,
      streetSize,
      measure,
      (maxWidth * streetSize) / 24,
    );
    ctx.font = 'bold ' + street.size + 'px ' + font;
    let bottom = inset + logoHeight + 9;
    const baselines = street.lines.map((line) => {
      const metrics = ctx.measureText(line);
      const y = bottom + metrics.actualBoundingBoxAscent;
      bottom = y + metrics.actualBoundingBoxDescent + 6;
      return y;
    });
    ctx.font = 'bold ' + localitySize + 'px ' + font;
    const placeWidth = measure(place);
    const placeSize = localitySize * Math.min(1, maxWidth / Math.max(1, placeWidth));
    return { ...street, baselines, height: Math.ceil(bottom + placeSize + inset), placeSize };
  }, [name, place, loaded]);
  return (
    <svg
      className="street-sign"
      viewBox={`0 0 ${width} ${height}`}
      style={{ width: '100%' }}
      role="img"
      aria-label={[name, locality, 'London Borough of Hounslow'].filter(Boolean).join(', ')}
      fontFamily={font}
      fontWeight="bold"
      fill="#000"
    >
      <rect width={width} height={height} />
      <rect x="6" y="8" width={width - 12} height={height - 16} rx="6" fill="#fff" />
      <image
        href="/icons/boroughs/hounslow.png"
        x={inset}
        y={inset}
        width={logoWidth}
        height={logoHeight}
      />
      {lines.map((line, i) => (
        <text key={i} x={width / 2} y={baselines[i]} textAnchor="middle" fontSize={size}>
          {line}
        </text>
      ))}
      <text x={width - inset} y={height - inset} textAnchor="end" fontSize={placeSize}>
        {place}
      </text>
    </svg>
  );
}
