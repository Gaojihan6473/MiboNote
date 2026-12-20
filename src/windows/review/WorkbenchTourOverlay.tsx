import {
  TourBlurBackdrop,
  TourCard,
  TourLink,
  TOUR_HEIGHT,
  TOUR_WIDTH,
  type TourBox as BoxRect,
} from "./TourCard";
import { useCallback, useEffect, useId, useLayoutEffect, useState, type RefObject } from "react";

export interface WorkbenchTourStep {
  id: "draft" | "settle" | "drawer" | "search";
  title: string;
  desc: string;
}

export const WORKBENCH_TOUR_STEPS: readonly WorkbenchTourStep[] = [
  {
    id: "draft",
    title: "新记录先放在草稿里",
    desc: "点开卡片可查看全文、添加批注，或加星标收藏重点。",
  },
  {
    id: "settle",
    title: "14 天未编辑自动归入未分组",
    desc: "14 天未编辑的草稿会自动移到「抽屉 - 未分组」，内容和星标原样保留。",
  },
  {
    id: "drawer",
    title: "用抽屉分组整理想法",
    desc: "点「＋」新建分组，将左侧卡片拖入即可按主题归类。",
  },
  {
    id: "search",
    title: "搜索全部记录",
    desc: "输入关键词，或输入 # 按标签筛选，同时查找草稿与抽屉内容。",
  },
];

interface TourLayout {
  hostW: number;
  columnCenter: number;
  hostH: number;
  card: BoxRect;
  spot: BoxRect | null;
}

const CARD_MIN_WIDTH = 356;

function unionRects(rects: DOMRect[]): DOMRect | null {
  const valid = rects.filter((r) => r.width > 0 && r.height > 0);
  if (valid.length === 0) return null;
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const r of valid) {
    if (r.left < left) left = r.left;
    if (r.top < top) top = r.top;
    if (r.right > right) right = r.right;
    if (r.bottom > bottom) bottom = r.bottom;
  }
  return new DOMRect(left, top, right - left, bottom - top);
}

/** 获取纸叠真实可见边界，忽略外层为了多叠错角预留的空透明边距 */
function measureVisibleStackRect(stackEl: HTMLElement): DOMRect {
  const parts = Array.from(
    stackEl.querySelectorAll<HTMLElement>(
      ".qb-drawer-stack-top, .qb-drawer-stack-b1, .qb-drawer-stack-b2",
    ),
  );
  return unionRects(parts.map((el) => el.getBoundingClientRect())) ?? stackEl.getBoundingClientRect();
}

function WorkbenchTourIllustration({ stepId }: { stepId: WorkbenchTourStep["id"] }) {
  if (stepId === "draft") {
    return (
      <svg viewBox="0 0 120 92" className="block h-[72px] w-[94px]" aria-hidden="true">
        <rect
          x="14"
          y="12"
          width="92"
          height="68"
          rx="10"
          fill="var(--tour-illus-surface)"
          stroke="var(--accent-beacon)"
          strokeWidth="1.8"
        />
        <circle cx="30" cy="28" r="4" fill="var(--accent-beacon)" />
        <line
          x1="41"
          y1="28"
          x2="84"
          y2="28"
          stroke="var(--text-primary)"
          strokeWidth="2.6"
          strokeLinecap="round"
          opacity="0.82"
        />
        <line
          x1="27"
          y1="45"
          x2="92"
          y2="45"
          stroke="var(--tour-illus-stroke)"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <line
          x1="27"
          y1="57"
          x2="72"
          y2="57"
          stroke="var(--tour-illus-stroke)"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path
          d="M87 53 L89.2 57.5 L94 58.2 L90.5 61.6 L91.4 66.4 L87 64.1 L82.6 66.4 L83.5 61.6 L80 58.2 L84.8 57.5 Z"
          fill="var(--accent-beacon)"
          opacity="0.9"
        />
      </svg>
    );
  }

  if (stepId === "settle") {
    return (
      <svg viewBox="0 0 120 92" className="block h-[72px] w-[94px]" aria-hidden="true">
        <rect
          x="28"
          y="10"
          width="64"
          height="22"
          rx="6"
          fill="var(--tour-illus-surface)"
          stroke="var(--accent-beacon)"
          strokeWidth="1.6"
        />
        <line
          x1="40"
          y1="21"
          x2="80"
          y2="21"
          stroke="var(--text-primary)"
          strokeWidth="2.2"
          strokeLinecap="round"
          opacity="0.72"
        />
        <line
          x1="60"
          y1="35"
          x2="60"
          y2="55"
          stroke="var(--accent-beacon)"
          strokeWidth="1.8"
          strokeDasharray="3 3"
        />
        <path
          d="M55 51 L60 57 L65 51"
          fill="none"
          stroke="var(--accent-beacon)"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <rect
          x="20"
          y="61"
          width="80"
          height="22"
          rx="7"
          fill="var(--accent-save-bg)"
          stroke="var(--status-exported-border)"
          strokeWidth="1.6"
        />
        <path
          d="M46 72 L52 72 M58 72 L76 72"
          stroke="var(--accent-save)"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (stepId === "drawer") {
    return (
      <svg viewBox="0 0 120 92" className="block h-[72px] w-[94px]" aria-hidden="true">
        <rect
          x="16"
          y="14"
          width="88"
          height="26"
          rx="7"
          fill="var(--tour-illus-surface)"
          stroke="var(--tour-illus-stroke)"
          strokeWidth="1.5"
        />
        <line
          x1="28"
          y1="27"
          x2="62"
          y2="27"
          stroke="var(--text-primary)"
          strokeWidth="2.2"
          strokeLinecap="round"
          opacity="0.72"
        />
        <circle cx="90" cy="27" r="3" fill="var(--tour-illus-stroke)" />
        <rect
          x="16"
          y="48"
          width="88"
          height="28"
          rx="7"
          fill="var(--accent-beacon-bg)"
          stroke="var(--accent-beacon)"
          strokeWidth="1.6"
          strokeDasharray="4 3"
        />
        <path
          d="M60 56 V68 M54 62 H66"
          stroke="var(--accent-beacon)"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 120 92" className="block h-[72px] w-[94px]" aria-hidden="true">
      <rect
        x="14"
        y="14"
        width="92"
        height="26"
        rx="8"
        fill="var(--tour-illus-surface)"
        stroke="var(--accent-beacon)"
        strokeWidth="1.7"
      />
      <circle cx="30" cy="27" r="5" fill="none" stroke="var(--accent-beacon)" strokeWidth="1.9" />
      <line
        x1="34"
        y1="31"
        x2="38"
        y2="35"
        stroke="var(--accent-beacon)"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <line
        x1="46"
        y1="27"
        x2="78"
        y2="27"
        stroke="var(--tour-illus-stroke)"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <text
        x="92"
        y="32"
        textAnchor="middle"
        fontSize="14"
        fontWeight="700"
        fontFamily="var(--font-mono)"
        fill="var(--accent-beacon)"
      >
        #
      </text>
      <path
        d="M44 44 L36 56 M76 44 L84 56"
        stroke="var(--accent-beacon)"
        strokeWidth="1.6"
        strokeDasharray="3 3"
        strokeLinecap="round"
      />
      <rect
        x="14"
        y="59"
        width="41"
        height="20"
        rx="6"
        fill="var(--tour-illus-surface)"
        stroke="var(--tour-illus-stroke)"
        strokeWidth="1.4"
      />
      <rect
        x="65"
        y="59"
        width="41"
        height="20"
        rx="6"
        fill="var(--tour-illus-surface)"
        stroke="var(--tour-illus-stroke)"
        strokeWidth="1.4"
      />
    </svg>
  );
}

interface WorkbenchTourOverlayProps {
  hostRef: RefObject<HTMLDivElement | null>;
  stepIndex: number;
  onChangeStep: (nextIndex: number) => void;
  onClose: (skipped?: boolean) => void;
}

export function WorkbenchTourOverlay({
  hostRef,
  stepIndex,
  onChangeStep,
  onClose,
}: WorkbenchTourOverlayProps) {
  const uid = useId().replace(/:/g, "");
  const maskId = `qb-wb-tour-mask-${uid}`;
  const step = WORKBENCH_TOUR_STEPS[stepIndex] ?? WORKBENCH_TOUR_STEPS[0];
  const [layout, setLayout] = useState<TourLayout | null>(null);

  const measureLayout = useCallback(
    (autoScroll: boolean) => {
      const hostEl = hostRef.current;
      if (!hostEl) return;

      const hostRect = hostEl.getBoundingClientRect();
      if (hostRect.width <= 0 || hostRect.height <= 0) return;

      const railEl = hostEl.querySelector<HTMLElement>('[data-drawer-rail="true"]');
      const railListEl = hostEl.querySelector<HTMLElement>(".qb-drawer-rail-list");
      const railRect = railEl ? railEl.getBoundingClientRect() : null;
      const leftPaneW = railRect
        ? Math.max(CARD_MIN_WIDTH, railRect.left - hostRect.left)
        : hostRect.width;

      const cardW = Math.round(
        Math.min(TOUR_WIDTH, Math.max(CARD_MIN_WIDTH, leftPaneW - 40)),
      );
      const cardX = Math.round(Math.max(16, leftPaneW - cardW - 36));
      const cardY = Math.round(Math.max(108, hostRect.height * 0.38 - TOUR_HEIGHT / 2));
      const card: BoxRect = { x: cardX, y: cardY, w: cardW, h: TOUR_HEIGHT };

      const resolveRawTargetRect = (): {
        rect: DOMRect;
        padX: number;
        padY: number;
        inRail: boolean;
      } | null => {
        if (step.id === "draft") {
          const wrapEl = hostEl.querySelector<HTMLElement>('[data-workbench-tour-target="draft"]');
          if (!wrapEl) return null;
          const headerEl = wrapEl.querySelector<HTMLElement>(
            '[data-workbench-tour-part="draft-header"]',
          );
          const stackEl = wrapEl.querySelector<HTMLElement>('[data-drawer-draft="true"]');
          const rects: DOMRect[] = [];
          if (headerEl) rects.push(headerEl.getBoundingClientRect());
          if (stackEl) rects.push(measureVisibleStackRect(stackEl));
          const merged = unionRects(rects) ?? wrapEl.getBoundingClientRect();
          return { rect: merged, padX: 9, padY: 8, inRail: true };
        }

        if (step.id === "settle") {
          const unfiledEl = hostEl.querySelector<HTMLElement>('[data-drawer-unfiled="true"]');
          if (!unfiledEl) return null;
          return { rect: measureVisibleStackRect(unfiledEl), padX: 8, padY: 7, inRail: true };
        }

        if (step.id === "drawer") {
          const sectionEl = hostEl.querySelector<HTMLElement>(
            '[data-workbench-tour-target="drawer-section"]',
          );
          if (!sectionEl) return null;
          const headerEl = sectionEl.querySelector<HTMLElement>(
            '[data-workbench-tour-target="drawer-header"]',
          );
          const listEl = sectionEl.querySelector<HTMLElement>('[data-drawer-group-list="true"]');
          const rects: DOMRect[] = [];
          if (headerEl) rects.push(headerEl.getBoundingClientRect());
          if (listEl) {
            const stacks = Array.from(listEl.querySelectorAll<HTMLElement>(".qb-drawer-stack"));
            for (const s of stacks) rects.push(measureVisibleStackRect(s));
            // 包含无分组时的虚线建组引导槽
            const emptySlot = sectionEl.querySelector<HTMLElement>(
              '[data-drawer-empty-group-drop="true"]',
            );
            if (emptySlot) rects.push(emptySlot.getBoundingClientRect());
          }
          // 兜底把抽屉区除上边距外的所有直接可见子块纳入，确保无分组引导框也被完整框住
          const children = Array.from(sectionEl.children) as HTMLElement[];
          for (const child of children) {
            if (child === listEl) continue;
            rects.push(child.getBoundingClientRect());
          }
          const merged = unionRects(rects) ?? sectionEl.getBoundingClientRect();
          return { rect: merged, padX: 9, padY: 8, inRail: true };
        }

        const searchEl = hostEl.querySelector<HTMLElement>('[data-workbench-tour-target="search"]');
        if (!searchEl) return null;
        return { rect: searchEl.getBoundingClientRect(), padX: 6, padY: 5, inRail: false };
      };

      let target = resolveRawTargetRect();

      // 若目标位于右侧抽屉栏且当前滚出可视区，自动滚回可视区内再重测
      if (autoScroll && target?.inRail && railListEl) {
        const listRect = railListEl.getBoundingClientRect();
        const margin = 18;
        if (target.rect.top < listRect.top + margin) {
          railListEl.scrollTop = Math.max(
            0,
            railListEl.scrollTop - (listRect.top + margin - target.rect.top),
          );
          target = resolveRawTargetRect();
        } else if (target.rect.bottom > listRect.bottom - margin) {
          railListEl.scrollTop += target.rect.bottom - (listRect.bottom - margin);
          target = resolveRawTargetRect();
        }
      }

      let spot: BoxRect | null = null;
      if (target) {
        const minX = target.inRail && railRect ? railRect.left - hostRect.left + 6 : 8;
        const maxX = hostRect.width - 8;
        const minY = 6;
        const maxY = target.inRail ? hostRect.height - 46 : cardY - 14;

        const left = Math.round(Math.max(minX, target.rect.left - hostRect.left - target.padX));
        const right = Math.round(Math.min(maxX, target.rect.right - hostRect.left + target.padX));
        const top = Math.round(Math.max(minY, target.rect.top - hostRect.top - target.padY));
        const bottom = Math.round(Math.min(maxY, target.rect.bottom - hostRect.top + target.padY));

        if (right > left + 20 && bottom > top + 16) {
          spot = { x: left, y: top, w: right - left, h: bottom - top };
        }
      }

      setLayout({
        hostW: Math.round(hostRect.width),
        columnCenter: leftPaneW / 2,
        hostH: Math.round(hostRect.height),
        card,
        spot,
      });
    },
    [hostRef, step.id],
  );

  useLayoutEffect(() => {
    let raf1 = 0;
    let raf2 = 0;
    raf1 = window.requestAnimationFrame(() => {
      measureLayout(true);
      raf2 = window.requestAnimationFrame(() => {
        measureLayout(false);
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
    };
  }, [measureLayout, step.id]);

  useEffect(() => {
    const hostEl = hostRef.current;
    if (!hostEl) return;

    const railListEl = hostEl.querySelector<HTMLElement>(".qb-drawer-rail-list");
    const mainScrollEl = hostEl.querySelector<HTMLElement>(".qb-drawer-main-scroll");
    const handleSync = () => measureLayout(false);

    railListEl?.addEventListener("scroll", handleSync, { passive: true });
    mainScrollEl?.addEventListener("scroll", handleSync, { passive: true });
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(handleSync);
      observer.observe(hostEl);
    }
    window.addEventListener("resize", handleSync);

    return () => {
      railListEl?.removeEventListener("scroll", handleSync);
      mainScrollEl?.removeEventListener("scroll", handleSync);
      window.removeEventListener("resize", handleSync);
      observer?.disconnect();
    };
  }, [hostRef, measureLayout]);

  return (
    <div
      data-workbench-tour="true"
      data-tour-step={step.id}
      role="region"
      aria-label="使用指引"
      className="absolute inset-0 z-40"
    >
      {/* 轻柔焦暗幕 + SVG 精准挖孔与暖琥珀高亮框 */}
      {layout && (
        <>
          <TourBlurBackdrop width={layout.hostW} height={layout.hostH} spot={layout.spot} />
          <svg
            width={layout.hostW}
            height={layout.hostH}
            viewBox={`0 0 ${layout.hostW} ${layout.hostH}`}
            className="pointer-events-none absolute inset-0"
            aria-hidden="true"
          >
            <defs>
              <mask id={maskId}>
                <rect width={layout.hostW} height={layout.hostH} fill="#ffffff" />
                {layout.spot && (
                  <rect
                    x={layout.spot.x}
                    y={layout.spot.y}
                    width={layout.spot.w}
                    height={layout.spot.h}
                    rx="11"
                    fill="#000000"
                  />
                )}
              </mask>
            </defs>
            <rect
              width={layout.hostW}
              height={layout.hostH}
              fill="var(--tour-scrim)"
              mask={`url(#${maskId})`}
            />
            {layout.spot && (
              <TourLink
                card={layout.card}
                spot={layout.spot}
                columnCenter={layout.columnCenter}
                anchor={step.id === "search" ? "above" : "right"}
              />
            )}
          </svg>
        </>
      )}

      {layout && (
        <TourCard
          workbench
          box={layout.card}
          steps={WORKBENCH_TOUR_STEPS}
          index={stepIndex}
          onChange={onChangeStep}
          onClose={onClose}
        >
          <WorkbenchTourIllustration stepId={step.id} />
        </TourCard>
      )}
    </div>
  );
}
