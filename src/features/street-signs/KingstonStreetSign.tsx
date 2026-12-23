import { useSignFonts } from './useSignFonts';
import { useMemo } from 'react';
import { streetSignLayout } from './streetSignLayout';

const streetFont = '"Bexley Kindersley", serif';
const transport = '"Sign Transport", sans-serif';
const inset = 12,
  topInset = 18,
  logoWidth = 40,
  left = inset + logoWidth + 12,
  maxWidth = 380 - left - inset;
const footerFontSize = 20;

export default function KingstonStreetSign({
  name,
  postcode,
  locality = '',
}: {
  name: string;
  postcode: string;
  locality?: string;
}) {
  const loaded = useSignFonts('36px ' + streetFont, footerFontSize + 'px ' + transport);
  const signLocality = /^Kingston upon Thames$/i.test(locality) ? 'Kingston' : locality;
  const place = signLocality.toUpperCase();
  const { lines, size, baselines, width, height, rowHeight, footerSize, footerY } = useMemo(() => {
    const ctx = document.createElement('canvas').getContext('2d')!;
    const measure = (text: string) => ctx.measureText(text).width;
    ctx.font = '36px ' + streetFont;
    const street = streetSignLayout(name.toUpperCase(), maxWidth, 36, measure, (maxWidth * 36) / 30);
    ctx.font = street.size + 'px ' + streetFont;
    let bottom = topInset;
    const baselines = street.lines.map((line) => {
      const metrics = ctx.measureText(line);
      const y = bottom + metrics.actualBoundingBoxAscent;
      bottom = y + metrics.actualBoundingBoxDescent + 4;
      return y;
    });
    const textHeight = bottom - topInset - 4;
    const rowHeight = Math.max(textHeight, (logoWidth * 842) / 960);
    const offset = (rowHeight - textHeight) / 2;
    ctx.font = footerFontSize + 'px ' + transport;
    const gap = postcode && place ? 14 : 0;
    const labels = measure(postcode) + measure(place);
    const footerSize = footerFontSize * Math.min(1, (maxWidth - gap) / Math.max(1, labels));
    const width = Math.ceil(left + Math.max(street.width, Math.min(maxWidth, labels + gap)) + inset);
    const height = Math.ceil(topInset + rowHeight + 6 + footerSize + inset);
    return {
      ...street,
      baselines: baselines.map((y) => y + offset),
      width,
      height,
      rowHeight,
      footerSize,
      footerY: height - inset,
    };
  }, [name, postcode, place, loaded]);
  return (
    <svg
      className="street-sign"
      viewBox={`0 0 ${width} ${height}`}
      style={{ width: (100 * width) / 380 + '%' }}
      role="img"
      aria-label={[name, postcode, signLocality].filter(Boolean).join(', ')}
    >
      <rect
        x="2"
        y="2"
        width={width - 4}
        height={height - 4}
        fill="#fff"
        stroke="#000"
        strokeWidth="4"
      />
      <image
        href="/icons/boroughs/kingston.webp"
        x={inset}
        y={topInset}
        width={logoWidth}
        height={rowHeight}
      />
      {lines.map((line, i) => (
        <text
          key={i}
          x={left}
          y={baselines[i]}
          textAnchor="start"
          fontSize={size}
          fontFamily={streetFont}
          fill="#000"
        >
          {line}
        </text>
      ))}
      <g fontFamily={transport} fontSize={footerSize}>
        <text x={left} y={footerY} fill="#c8102e">
          {postcode}
        </text>
        <text x={width - inset} y={footerY} textAnchor="end" fill="#00693f">
          {place}
        </text>
      </g>
    </svg>
  );
}
