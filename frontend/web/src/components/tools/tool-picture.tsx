import type { CSSProperties, ReactNode } from 'react';

import { cn } from '@/lib/utils';

/** Where a moving part starts, and its turn in the order. See .fix in globals.css. */
const from = (transform: string, order = 0) =>
  ({ '--from': transform, '--i': order }) as CSSProperties;

function Photo({ x, y, width }: { x: number; y: number; width: number }) {
  const height = width * 0.75;

  return (
    <g transform={`translate(${x} ${y})`}>
      <rect fill="#fff" height={height} rx="4" width={width} />
      <circle
        className="fill-coral"
        cx={width * 0.28}
        cy={height * 0.32}
        r={width * 0.09}
      />
      <path
        className="fill-accent"
        d={`M${width * 0.1} ${height * 0.86}L${width * 0.42} ${height * 0.42}L${width * 0.6} ${height * 0.64}L${width * 0.7} ${height * 0.52}L${width * 0.9} ${height * 0.86}Z`}
      />
    </g>
  );
}

function Sheet({
  x,
  y,
  className,
}: {
  x: number;
  y: number;
  className: string;
}) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path
        d="M0 4a4 4 0 0 1 4-4h24l12 12v40a4 4 0 0 1-4 4H4a4 4 0 0 1-4-4Z"
        fill="#fff"
      />
      <path className={className} d="M28 0l12 12H28Z" />
      <path
        className="stroke-gray-300"
        d="M8 22h24M8 31h24M8 40h15"
        strokeLinecap="round"
        strokeWidth="4"
      />
    </g>
  );
}

const pictures: Record<string, { field: string; art: ReactNode }> = {
  'materials-estimator': {
    field: 'bg-field-violet',
    art: (
      <>
        <rect
          className="fill-accent"
          height="18"
          rx="2"
          width="36"
          x="22"
          y="62"
        />
        <rect
          className="fill-accent"
          height="18"
          rx="2"
          width="36"
          x="62"
          y="62"
        />
        <rect fill="#fff" height="18" rx="2" width="36" x="42" y="40" />
        <g className="fix" style={from('translate(22px, -14px)')}>
          <rect
            className="fill-cyan"
            height="18"
            rx="2"
            width="36"
            x="22"
            y="18"
          />
        </g>
      </>
    ),
  },
  'passport-photo': {
    field: 'bg-field-violet',
    art: (
      <>
        {[0, 1, 2, 3].map((index) => (
          <g
            key={index}
            transform={`translate(${30 + (index % 2) * 32} ${11 + (index >> 1) * 38})`}
          >
            <g
              className={index === 0 ? undefined : 'fix'}
              style={
                index === 0
                  ? undefined
                  : from(
                      `translate(${-(index % 2) * 32}px, ${-(index >> 1) * 38}px)`,
                    )
              }
            >
              <rect fill="#fff" height="36" rx="3" width="28" />
              <circle className="fill-cyan" cx="14" cy="14" r="6" />
              <path className="fill-accent" d="M4 33a10 10 0 0 1 20 0Z" />
            </g>
          </g>
        ))}
      </>
    ),
  },
  'text-extractor': {
    field: 'bg-field-amber',
    art: (
      <>
        <Sheet className="fill-accent" x={40} y={20} />
        <path
          className="stroke-accent"
          d="M30 26V12h14M76 12h14v14M90 70v14H76M44 84H30V70"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="4"
        />
        <g className="fix" style={from('translate(0, -24px)')}>
          <path
            className="stroke-accent"
            d="M24 60h72"
            strokeLinecap="round"
            strokeWidth="5"
          />
        </g>
      </>
    ),
  },
  'qr-code': {
    field: 'bg-field-coral',
    art: (
      <>
        <rect fill="#fff" height="64" rx="6" width="64" x="28" y="16" />
        <path
          className="stroke-accent"
          d="M38 26h12v12H38ZM70 26h12v12H70ZM38 58h12v12H38Z"
          fill="none"
          strokeWidth="5"
        />
        <g className="fix" style={from('translate(26px, 14px)')}>
          <path
            className="fill-accent"
            d="M58 24h6v8h-6ZM57 44h8v8h-8ZM72 46h12v6H72ZM36 46h10v6H36ZM58 60h6v12h-6Z"
          />
          <rect
            className="fill-accent"
            height="13"
            rx="2"
            width="13"
            x="71"
            y="59"
          />
        </g>
      </>
    ),
  },
  'cv-builder': {
    field: 'bg-field-cyan',
    art: (
      <>
        <Sheet className="fill-accent" x={48} y={14} />
        <g className="fix" style={from('translate(-22px, 14px) scale(0.5)')}>
          <circle className="fill-cyan" cx="40" cy="50" r="10" />
          <path className="fill-accent" d="M22 82a18 18 0 0 1 36 0Z" />
        </g>
      </>
    ),
  },
  invoice: {
    field: 'bg-field-cyan',
    art: (
      <>
        <Sheet className="fill-accent" x={34} y={18} />
        <g className="fix" style={from('translate(22px, -16px) scale(0.5)')}>
          <circle className="fill-cyan" cx="78" cy="68" r="15" />
          <path
            className="stroke-accent"
            d="M74 60v16M84 60l-9 8 9 8"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="3.5"
          />
        </g>
      </>
    ),
  },
  'image-compress': {
    field: 'bg-field-cyan',
    art: (
      <>
        <rect
          className="stroke-accent"
          fill="none"
          height="72"
          opacity="0.45"
          rx="6"
          strokeDasharray="5 5"
          strokeWidth="2"
          width="96"
          x="12"
          y="12"
        />
        <g className="fix" style={from('scale(1.8)')}>
          <Photo width={52} x={34} y={28} />
        </g>
      </>
    ),
  },
  'image-resize': {
    field: 'bg-field-coral',
    art: (
      <>
        <g className="fix" style={from('scale(0.6)')}>
          <Photo width={76} x={22} y={19.5} />
        </g>
        <g
          className="stroke-accent"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="4"
        >
          <path
            className="fix"
            d="M14 26V12h14"
            style={from('translate(14px, 11px)', 1)}
          />
          <path
            className="fix"
            d="M106 70v14H92"
            style={from('translate(-14px, -11px)', 1)}
          />
        </g>
      </>
    ),
  },
  'background-removal': {
    field: 'bg-field-amber',
    art: (
      <>
        <rect fill="#fff" height="64" rx="6" width="84" x="18" y="16" />
        <path
          className="stroke-gray-300"
          d="M26 24h68M34 32h68M26 40h68M34 48h68M26 56h68M34 64h68M26 72h68"
          strokeDasharray="8 8"
          strokeWidth="8"
        />
        <g className="fix" style={from('translate(-14px, 10px)')}>
          <path
            className="stroke-accent"
            d="M74 40h6a9 9 0 0 1 0 18h-6"
            fill="none"
            strokeWidth="6"
          />
          <path
            className="fill-accent"
            d="M38 30h38v28a12 12 0 0 1-12 12H50a12 12 0 0 1-12-12Z"
          />
        </g>
      </>
    ),
  },
  'image-convert': {
    field: 'bg-field-violet',
    art: (
      <>
        <g className="fix" style={from('translate(24px, 18px)')}>
          <rect
            className="fill-accent"
            height="45"
            rx="6"
            width="60"
            x="14"
            y="12"
          />
        </g>
        <g className="fix" style={from('translate(-24px, -18px)')}>
          <rect
            className="fill-field-violet"
            height="50"
            rx="7"
            width="65"
            x="43"
            y="33"
          />
          <Photo width={60} x={46} y={35.5} />
        </g>
      </>
    ),
  },
  'pdf-merge': {
    field: 'bg-field-cyan',
    art: (
      <>
        <g className="fix" style={from('translate(-26px, 4px) rotate(-10deg)')}>
          <Sheet className="fill-accent" x={30} y={14} />
        </g>
        <g className="fix" style={from('translate(26px, 6px) rotate(10deg)')}>
          <Sheet className="fill-cyan" x={49} y={26} />
        </g>
      </>
    ),
  },
  'pdf-sign': {
    field: 'bg-field-cyan',
    art: (
      <>
        <g transform="translate(-20 -20) scale(1.4)">
          <Sheet className="fill-accent" x={37} y={23} />
        </g>
        <path
          className="fix stroke-accent"
          d="M50 78c4-12 10-14 9-5s-4 9 2 1 8-6 8 0 5 3 12-2"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="3.5"
          style={from('translate(26px, 18px)')}
        />
      </>
    ),
  },
  'pdf-edit': {
    field: 'bg-field-amber',
    art: (
      <>
        <rect fill="#fff" height="80" rx="6" width="60" x="30" y="8" />
        {[20, 42, 64].map((y, row) => (
          <g key={y}>
            <rect
              className="fill-none stroke-accent"
              height="12"
              rx="2.5"
              strokeWidth="2"
              width="12"
              x="38"
              y={y}
            />
            <path
              className="stroke-gray-300"
              d={`M58 ${y + 6}h24`}
              strokeLinecap="round"
              strokeWidth="4"
            />
            {row < 2 && (
              <path
                className="fix stroke-cyan"
                d={`M40.5 ${y + 6}l3 3.5l6-8`}
                fill="none"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="3.5"
                style={from('translate(30px, -10px)', row)}
              />
            )}
          </g>
        ))}
      </>
    ),
  },
  'pdf-split': {
    field: 'bg-field-violet',
    art: (
      <>
        <Sheet className="fill-accent" x={18} y={20} />
        <g className="fix" style={from('translate(-40px, 8px)')}>
          <Sheet className="fill-accent" x={64} y={12} />
        </g>
      </>
    ),
  },
  'pdf-compress': {
    field: 'bg-field-amber',
    art: (
      <>
        <rect
          className="stroke-accent"
          fill="none"
          height="80"
          opacity="0.45"
          rx="6"
          strokeDasharray="5 5"
          strokeWidth="2"
          width="60"
          x="30"
          y="8"
        />
        <g className="fix" style={from('scale(1.4)')}>
          <Sheet className="fill-accent" x={40} y={20} />
        </g>
      </>
    ),
  },
  'pdf-convert': {
    field: 'bg-field-coral',
    art: (
      <>
        <path
          d="M30 14a6 6 0 0 1 6-6h34l20 20v54a6 6 0 0 1-6 6H36a6 6 0 0 1-6-6Z"
          fill="#fff"
        />
        <path className="fill-accent" d="M70 8l20 20H70Z" />
        <g
          className="fix"
          style={from('translate(-34px, -14px) rotate(-12deg)')}
        >
          <rect
            className="fill-field-coral"
            height="33"
            rx="4"
            width="44"
            x="38"
            y="42"
          />
          <Photo width={40} x={40} y={43.5} />
        </g>
      </>
    ),
  },
};

/** A small drawing of what a tool does. Tools without one show nothing. */
export function ToolPicture({
  id,
  className,
}: {
  id: string;
  className?: string;
}) {
  const picture = pictures[id];

  if (!picture) return null;

  return (
    <div
      aria-hidden
      className={cn(
        'grid place-items-center overflow-hidden',
        picture.field,
        className,
      )}
    >
      <svg className="h-auto w-full max-w-40" viewBox="0 0 120 96">
        {picture.art}
      </svg>
    </div>
  );
}
