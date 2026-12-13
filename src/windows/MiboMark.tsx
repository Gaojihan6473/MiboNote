import { dockMark } from "./dockMark";

export function MiboMark({ className, launch = false }: { className: string; launch?: boolean }) {
  return (
    <svg className={className} viewBox="0 0 100 100" fill="var(--dock-logo-ink)" aria-hidden="true">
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
      </g>
    </svg>
  );
}
