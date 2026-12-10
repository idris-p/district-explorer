import {useEffect, useState} from 'react';
import {streetSignLayout} from './streetSignLayout';

const font = '"Sign Ministry", sans-serif';
const borough = 'LONDON BOROUGH OF ISLINGTON';
const inset = 12;
const postcodeSize = 26;
const available = 380 - 2 * inset;

export default function IslingtonStreetSign({name, postcode}: {name: string; postcode: string}) {
  const [, setFontReady] = useState(false);
  useEffect(() => {
    let active = true;
    document.fonts.load('36px ' + font).then(() => {
      if (active) setFontReady(true);
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  const code = postcode === 'Unavailable' ? '' : postcode.toUpperCase().split(',')
    .map(district => (district.trim().match(/\d+|[^\d]/g) ?? []).join('.'))
    .join(', ');
  const ctx = document.createElement('canvas').getContext('2d')!;
  const measure = (text: string) => ctx.measureText(text).width;
  ctx.font = '16px ' + font;
  const headingWidth = measure(borough);
  ctx.font = postcodeSize + 'px ' + font;
  const codeWidth = measure(code);
  const gap = code ? 12 : 0;
  ctx.font = '36px ' + font;
  const {lines} = streetSignLayout(name.toUpperCase(), available, 36, measure, available - codeWidth - gap);
  const lastWidth = measure(lines[lines.length - 1]) + codeWidth;
  const widest = Math.max(...lines.map(measure));
  const scale = Math.min(1, available / Math.max(1, widest), (available - gap) / Math.max(1, lastWidth));
  const width = 2 * inset + Math.ceil(Math.max(headingWidth, widest * scale, lastWidth * scale + gap));
  const baseline = (index: number) => 36 + (30 + index * 38) * scale;
  const lastBaseline = baseline(lines.length - 1);
  const height = lastBaseline + 16;

  return <svg className="street-sign" viewBox={`0 0 ${width} ${height}`} style={{width: 100 * width / 380 + '%'}}
    role="img" aria-label={[name, postcode === 'Unavailable' ? '' : postcode, borough].filter(Boolean).join(', ')}>
    <rect x="2" y="2" width={width - 4} height={height - 4} rx="5" fill="white" stroke="black" strokeWidth="4"/>

    <g fontFamily={font}>
      <text x={width / 2} y="25" textAnchor="middle" fontSize="16" fill="#c8102e">{borough}</text>
      {lines.map((line, index) => <text key={index} x={inset} y={baseline(index)} fontSize={36 * scale} fill="black">{line}</text>)}
      {code && <text x={width - inset} y={lastBaseline} textAnchor="end" fontSize={postcodeSize * scale} fill="#c8102e">{code}</text>}
    </g>
  </svg>;
}
