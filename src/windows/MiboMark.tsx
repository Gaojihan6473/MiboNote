import { dockMark } from "./dockMark";

export function MiboMark({
  className,
  launch = false,
  sheen = false,
}: {
  className: string;
  launch?: boolean;
  sheen?: boolean;
}) {
  return (
    <svg className={className} viewBox="0 0 100 100" fill="var(--dock-logo-ink)" aria-hidden="true">
      {sheen && !launch && (
        <defs>
          <clipPath id="mibo-dock-ribbon-clip">
            <path d={dockMark[2]} />
          </clipPath>
          <linearGradient id="mibo-dock-sheen" gradientUnits="userSpaceOnUse" x1="56" y1="12" x2="66" y2="34">
            <stop offset="0" stopColor="#ffffff" stopOpacity="0" />
            <stop offset="0.5" stopColor="#fffbe0" stopOpacity="0.68" />
            <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
        </defs>
      )}
      <path d={dockMark[0]} />
      <path d={dockMark[1]} />
      <g className="mibo-ribbon">
        <path d={dockMark[2]} fill="var(--dock-amber)" />
        {launch && <>
          <linearGradient id="mibo-sheen" gradientUnits="userSpaceOnUse" x1="60" x2="65" y1="-8" y2="8">
            <stop stopColor="white" stopOpacity="0" />
            <stop offset=".5" stopColor="#fffad9" stopOpacity=".67" />
            <stop offset="1" stopColor="white" stopOpacity="0" />
          </linearGradient>
          <path d={dockMark[2]} fill="url(#mibo-sheen)" />
        </>}
        {sheen && !launch && (
          <g clipPath="url(#mibo-dock-ribbon-clip)">
            <rect className="mibo-sheen-layer" x="48" y="10" width="34" height="24" fill="url(#mibo-dock-sheen)" />
          </g>
        )}
      </g>
    </svg>
  );
}
