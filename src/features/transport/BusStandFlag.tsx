import type { ReactNode } from 'react';

export const flagWidth = 457;
export default function BusStandFlag({
  height,
  name,
  children,
}: {
  height: number;
  name: string;
  children: ReactNode;
}) {
  return (
    <svg
      className="bus-stop-flag"
      viewBox={`0 0 ${flagWidth} ${height}`}
      role="img"
      aria-label={`${name}. Bus stand. Buses do not pick up passengers here.`}
    >
      <rect width={flagWidth} height={height} fill="white" />
      <rect width={flagWidth} height="20" fill="#e32119" />
      <image
        href="/icons/transport/buses.svg"
        x="40"
        y="40"
        width="148"
        height="120"
        preserveAspectRatio="xMinYMin meet"
      />
      <g fill="black">
        <text x="40" y="250" fontSize="90">
          Bus stand
        </text>
        <text fontSize="41.6">
          <tspan x="40" y="323">
            Buses do not pick up
          </tspan>
          <tspan x="40" y="365">
            passengers here
          </tspan>
        </text>
      </g>
      {children}
      <rect
        width={flagWidth}
        height={height}
        fill="none"
        stroke="black"
        strokeWidth="2"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
