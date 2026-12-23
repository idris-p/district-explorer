import { useSignFonts } from './useSignFonts';
import { useMemo } from 'react';
import { streetSignLayout } from './streetSignLayout';

const streetFont = '"Bexley Kindersley", serif';
const boroughFont = '"Bexley Optima", sans-serif';
const borough = 'London Borough of Bexley';
const suttonInset = 18;
const logoWidth = 44,
  logoRight = 16,
  textGap = 12;

export default function BexleyStreetSign({ name, sutton = false }: { name: string; sutton?: boolean }) {
  const textLeft = sutton ? suttonInset : 12;
  const textRightInset = sutton ? textLeft : logoRight + logoWidth + textGap;
  const loaded = useSignFonts('36px ' + streetFont, '16px ' + boroughFont);

  const { lines, size, width, height, baselines, headingBaseline } = useMemo(() => {
    const ctx = document.createElement('canvas').getContext('2d')!;
    const measure = (value: string) => ctx.measureText(value).width;
    ctx.font = '16px ' + boroughFont;
    const heading = ctx.measureText(borough.toUpperCase());
    ctx.font = '36px ' + streetFont;

    const maxWidth = 380 - textLeft - textRightInset;
    // Prefer one line while the name fits at 30 units or larger.
    const street = streetSignLayout(name.toUpperCase(), maxWidth, 36, measure, (maxWidth * 36) / 30);
    ctx.font = street.size + 'px ' + streetFont;
    const glyphs = street.lines.map((line) => ctx.measureText(line));
    const headingBaseline = 10 + heading.actualBoundingBoxAscent;
    let top = sutton ? suttonInset : headingBaseline + heading.actualBoundingBoxDescent + 4;
    const baselines = glyphs.map((metrics) => {
      const baseline = top + metrics.actualBoundingBoxAscent;
      top = baseline + metrics.actualBoundingBoxDescent + 4;
      return baseline;
    });
    const contentHeight = top + (sutton ? suttonInset - 4 : 6);
    const height = Math.ceil(Math.max(contentHeight, sutton ? 0 : logoWidth + 16));
    const offset = (height - contentHeight) / 2;
    return {
      ...street,
      headingBaseline: headingBaseline + offset,
      baselines: baselines.map((y) => y + offset),
      height,
      width: textLeft + Math.ceil(Math.max(sutton ? 0 : heading.width, street.width)) + textRightInset,
    };
  }, [name, loaded, sutton, textLeft, textRightInset]);
  const textCentre = (textLeft + width - textRightInset) / 2;
  return (
    <svg
      className="street-sign"
      viewBox={`0 0 ${width} ${height}`}
      style={{ width: Math.min(100, (100 * width) / 380) + '%' }}
      role="img"
      aria-label={sutton ? name : [name, borough].join(', ')}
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
      {!sutton && (
        <text
          x={textCentre}
          y={headingBaseline}
          textAnchor="middle"
          fontFamily={boroughFont}
          fontSize="16"
          fill="#0c3274"
        >
          {borough.toUpperCase()}
        </text>
      )}
      {lines.map((line, i) => (
        <text
          key={i}
          x={textCentre}
          y={baselines[i]}
          textAnchor="middle"
          fontSize={size}
          fontFamily={streetFont}
          fill="#000"
        >
          {line}
        </text>
      ))}
      {!sutton && (
        <image
          href="/icons/boroughs/bexley_ciu.png"
          x={width - logoRight - logoWidth}
          y={(height - logoWidth) / 2}
          width={logoWidth}
          height={logoWidth}
        />
      )}
    </svg>
  );
}
