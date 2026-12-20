import type { ReactNode } from "react";

export interface TourBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const TOUR_HEIGHT = 144;
export const TOUR_WIDTH = 536;

type Anchor = "right" | "above" | "settings";

/** 围绕高亮孔四边铺设极轻高斯模糊层，确保挖孔内部与左侧导航 100% 锐利 */
export function TourBlurBackdrop({
  width,
  height,
  spot,
  offsetX = 0,
}: {
  width: number;
  height: number;
  spot: TourBox | null;
  offsetX?: number;
}) {
  const leftBound = Math.max(0, Math.round(offsetX));
  const areaW = Math.max(0, Math.round(width - leftBound));
  if (areaW <= 0 || height <= 0) return null;

  const blurStyle = {
    backdropFilter: "blur(1.2px)",
    WebkitBackdropFilter: "blur(1.2px)",
  } as const;

  if (!spot) {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute"
        style={{ left: leftBound, top: 0, width: areaW, height, ...blurStyle }}
      />
    );
  }

  const x1 = Math.max(leftBound, Math.min(width, Math.round(spot.x)));
  const y1 = Math.max(0, Math.min(height, Math.round(spot.y)));
  const x2 = Math.max(x1, Math.min(width, Math.round(spot.x + spot.w)));
  const y2 = Math.max(y1, Math.min(height, Math.round(spot.y + spot.h)));
  const midH = Math.max(0, y2 - y1);

  return (
    <>
      {y1 > 0 && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute"
          style={{ left: leftBound, top: 0, width: areaW, height: y1, ...blurStyle }}
        />
      )}
      {height - y2 > 0 && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute"
          style={{ left: leftBound, top: y2, width: areaW, height: height - y2, ...blurStyle }}
        />
      )}
      {x1 > leftBound && midH > 0 && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute"
          style={{ left: leftBound, top: y1, width: x1 - leftBound, height: midH, ...blurStyle }}
        />
      )}
      {width - x2 > 0 && midH > 0 && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute"
          style={{ left: x2, top: y1, width: width - x2, height: midH, ...blurStyle }}
        />
      )}
    </>
  );
}

export function TourLink({
  card,
  spot,
  anchor,
  columnCenter,
}: {
  card: TourBox;
  spot: TourBox;
  anchor: Anchor;
  columnCenter?: number;
}) {
  const side = anchor === "right";
  const center = columnCenter ?? card.x + card.w / 2;
  const x = side
    ? spot.x
    : Math.min(
        spot.x + spot.w - 16,
        card.x + card.w - 16,
        Math.max(spot.x + 16, card.x + 16, center),
      );
  const y = side ? spot.y + spot.h / 2 : spot.y + spot.h;
  let path = `M ${x} ${card.y} V ${y}`;
  if (side) {
    const start = card.x + card.w;
    const cy = card.y + card.h / 2;
    const mid = (start + x) / 2;
    const radius = Math.max(0, Math.min(12, (x - start) / 3, Math.abs(y - cy) / 2));
    const turn = Math.sign(y - cy) * radius;
    path = `M ${start} ${cy} H ${mid - radius} Q ${mid} ${cy} ${mid} ${cy + turn}
      V ${y - turn} Q ${mid} ${y} ${mid + radius} ${y} H ${x}`;
  }
  return (
    <g fill="none" data-tour-link={anchor}>
      <rect
        x={spot.x}
        y={spot.y}
        width={spot.w}
        height={spot.h}
        rx="11"
        {...(anchor === "settings"
          ? { "data-tour-spotlight": true }
          : { "data-workbench-tour-spotlight": true })}
        stroke="var(--accent-beacon)"
        strokeWidth="1.6"
      />
      <path d={path} stroke="var(--bg-canvas)" strokeOpacity=".78" strokeWidth="3.6" />
      <path d={path} stroke="var(--accent-beacon)" strokeWidth="1.7" />
      <circle
        cx={x}
        cy={y}
        r="4.5"
        fill="var(--accent-beacon)"
        stroke="var(--bg-canvas)"
        strokeWidth="1.8"
      />
    </g>
  );
}

interface TourCardProps {
  box: TourBox;
  steps: readonly { id: string; title: string; desc: string }[];
  index: number;
  onChange: (index: number) => void;
  onClose: (skipped?: boolean) => void;
  children: ReactNode;
  workbench?: boolean;
}

export function TourCard({
  box,
  steps,
  index,
  onChange,
  onClose,
  children,
  workbench,
}: TourCardProps) {
  const step = steps[index];
  const last = index === steps.length - 1;
  const prefix = workbench ? "data-workbench-tour-" : "data-tour-";
  const mark = (name: string) => ({ [prefix + name]: "true" });
  return (
    <div
      {...mark("card")}
      className="absolute flex items-center gap-4 rounded-[14px] px-[18px]"
      style={{
        left: box.x,
        top: box.y,
        width: box.w,
        height: box.h,
        background: "var(--bg-elevated)",
        boxShadow: "var(--tour-card-shadow)",
      }}
    >
      {box.w >= 468 && (
        <div
          key={step.id}
          aria-hidden="true"
          className="qb-tour-content flex h-[86px] w-[102px] shrink-0 items-center justify-center rounded-[10px]"
          style={{ background: "var(--tour-illus-bg)" }}
        >
          {children}
        </div>
      )}
      <div className="relative h-full min-w-0 flex-1 pt-4">
        <div className="flex h-5 items-center justify-between gap-2">
          <strong className="truncate text-[15px] font-semibold tracking-tight">
            {step.title}
          </strong>
          {!last && (
            <button
              type="button"
              {...mark("skip")}
              onClick={() => onClose(true)}
              className="shrink-0 cursor-pointer border-0 bg-transparent px-1 py-2 text-xs text-[var(--text-secondary)] hover:underline"
            >
              跳过
            </button>
          )}
        </div>
        <p
          key={step.id}
          className="qb-tour-content mt-1.5 mb-0 text-[13px] leading-[1.56] text-[var(--text-secondary)]"
        >
          {step.desc}
        </p>
        <div className="absolute inset-x-0 bottom-[14px] flex h-8 items-center gap-2">
          <div className="mr-auto flex items-center gap-2">
            <div className="flex items-center gap-0.5">
              {steps.map((item, position) => {
                const active = position === index;
                const passed = position < index;
                return (
                  <button
                    type="button"
                    key={item.id}
                    aria-label={`第 ${position + 1} 步，${item.title}`}
                    aria-current={active ? "step" : undefined}
                    onClick={() => onChange(position)}
                    className="flex h-7 cursor-pointer items-center rounded-md border-0 bg-transparent px-0.5 hover:bg-[var(--bg-hover)]"
                  >
                    <span
                      className="block h-1 rounded-full transition-all duration-150"
                      style={{
                        width: active ? 22 : 10,
                        backgroundColor:
                          active || passed ? "var(--accent-beacon)" : "var(--text-muted)",
                        opacity: active ? 1 : passed ? 0.52 : 0.3,
                      }}
                    />
                  </button>
                );
              })}
            </div>
            <span
              className="qb-mono text-[11px] opacity-65"
              style={{ color: "var(--text-muted)" }}
            >
              {index + 1}/{steps.length}
            </span>
          </div>
          {index > 0 && (
            <button
              type="button"
              {...mark("prev")}
              className="qb-ctrl-btn h-8 w-[68px] text-xs"
              onClick={() => onChange(index - 1)}
            >
              上一步
            </button>
          )}
          <button
            type="button"
            {...mark("next")}
            onClick={() => (last ? onClose(false) : onChange(index + 1))}
            className="h-8 w-[72px] cursor-pointer rounded-lg border-0 bg-[var(--btn-send-bg)] text-xs font-semibold text-[var(--btn-send-fg)] hover:opacity-90"
          >
            {last ? "完成" : "下一步"}
          </button>
        </div>
      </div>
    </div>
  );
}
