import { streetSignLayout } from './streetSignLayout';
import { useSignFonts } from './useSignFonts';
import { useMemo } from 'react';

const red = '#d2232a';
const family = '"Greenwich Helvetica", Helvetica, Arial, sans-serif';

export default function GreenwichStreetSign({ name, postcode }: { name: string; postcode: string }) {
  const loaded = useSignFonts('bold 34px "Greenwich Helvetica"', 'italic 16px "Greenwich Georgia"');
  const codes = postcode === 'Unavailable' ? [] : postcode.split(', ');
  const {
    lines,
    size,
    plateWidth,
    plateHeight,
    crestWidth,
    crestHeight,
    crestX,
    nameLeft,
    lastBaseline,
    centre,
    postcodeCentre,
  } = useMemo(() => {
    const ctx = document.createElement('canvas').getContext('2d')!;
    const measure = (text: string) => ctx.measureText(text).width;
    ctx.font = 'bold 16px ' + family;
    const hasCode = postcode !== 'Unavailable';
    const codeWidth = hasCode ? Math.max(...postcode.split(', ').map(measure)) : 0;
    const crestGap = 4;
    const crestX = 6 + 7;
    const rightInset = hasCode ? 11 : 9;
    const codeSpace = hasCode ? codeWidth + 9 : 0;
    ctx.font = 'bold 34px ' + family;
    const crestWidth = 56;
    const nameLeft = crestX + crestWidth + crestGap;
    const maxWidth = 380 - nameLeft - codeSpace - rightInset;
    const { lines, width, size } = streetSignLayout(name.toUpperCase(), maxWidth, 34, measure, maxWidth);
    const extraHeight = (lines.length - 1) * 36;
    const lastBaseline = 42 + extraHeight;
    const plateHeight = lastBaseline + 34;
    const crestHeight = 63;
    ctx.font = 'italic 16px "Greenwich Georgia", Georgia, serif';
    const captionWidth = measure('Royal Borough of Greenwich');
    const plateWidth = Math.ceil(nameLeft + Math.max(width + codeSpace, captionWidth) + rightInset);
    const centre = Math.max(nameLeft + width / 2, nameLeft + captionWidth / 2);
    return {
      lines,
      size,
      plateWidth,
      plateHeight,
      crestWidth,
      crestHeight,
      crestX,
      nameLeft,
      lastBaseline,
      centre,
      postcodeCentre: plateWidth - rightInset - codeWidth / 2,
    };
  }, [name, postcode, loaded]);
  return (
    <svg
      className="greenwich-sign"
      viewBox={`0 0 ${plateWidth} ${plateHeight}`}
      style={{ width: (100 * plateWidth) / 380 + '%', maxWidth: '100%' }}
      role="img"
      aria-label={[name, 'Royal Borough of Greenwich', ...codes].join(', ')}
    >
      <title>
        {name} — Royal Borough of Greenwich {codes.join(', ')}
      </title>
      <rect
        x="3"
        y="3"
        width={plateWidth - 6}
        height={plateHeight - 6}
        rx="10"
        fill="#fff"
        stroke="#000"
        strokeWidth="6"
      />
      <image
        href="/icons/boroughs/greenwich_coa.svg"
        x={crestX}
        y={(plateHeight - crestHeight) / 2}
        width={crestWidth}
        height={crestHeight}
      />
      <g textAnchor="start" fontFamily={family} fontWeight="bold">
        {lines.map((line, i) => (
          <text
            key={i}
            x={nameLeft}
            y={lastBaseline - (lines.length - 1 - i) * 36}
            fontSize={size}
            fill="#000"
          >
            {line}
          </text>
        ))}
        {codes.map((code, i) => (
          <text
            key={code}
            x={postcodeCentre}
            textAnchor="middle"
            y={lastBaseline - (codes.length - 1 - i) * 16}
            fontSize="16"
            fill={red}
          >
            {code}
          </text>
        ))}
      </g>
      <text
        x={centre}
        y={plateHeight - 14}
        textAnchor="middle"
        fontFamily='"Greenwich Georgia", Georgia, serif'
        fontStyle="italic"
        fontSize="16"
        fill={red}
      >
        Royal Borough of Greenwich
      </text>
    </svg>
  );
}
