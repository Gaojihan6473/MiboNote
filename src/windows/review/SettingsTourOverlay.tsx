import { useCallback, useEffect, useId, useLayoutEffect, useState, type RefObject } from "react";
import type { SettingsSection } from "./SettingsTabView";

export interface SettingsTourStep {
  id: "general" | "ai" | "export" | "external" | "shortcuts";
  section: SettingsSection;
  targetId: string;
  title: string;
  desc: string;
}

export const SETTINGS_TOUR_STEPS: readonly SettingsTourStep[] = [
  {
    id: "general",
    section: "general",
    targetId: "reminder",
    title: "设置何时提醒你回看",
    desc: "选固定时段或记完几小时后再提醒，平时不打扰，到点右缘亮灯。",
  },
  {
    id: "ai",
    section: "ai",
    targetId: "ai-model",
    title: "配好 AI 自动理思路，也能语音记",
    desc: "不配也能正常用。填好 API Key 可自动生成参考线索；拉到下面可开语音输入。",
  },
  {
    id: "export",
    section: "export",
    targetId: "export-all",
    title: "把笔记导出到电脑文件夹",
    desc: "选好存放位置和文件方式后，在每条记录里点「导出」即可存为 Markdown。",
  },
  {
    id: "external",
    section: "external",
    targetId: "external-cli",
    title: "让电脑里的 AI 帮你查笔记",
    desc: "先在上方开开关并勾选抽屉，再依次点这两个按钮发给 AI，只看不改。",
  },
  {
    id: "shortcuts",
    section: "shortcuts",
    targetId: "shortcuts-capture",
    title: "随时随地一键记下想法",
    desc: "双击右 Alt 或点屏幕右缘即可开始记录，其他快捷键忘了随时来这里查。",
  },
];

interface BoxRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface TourLayout {
  dialogW: number;
  dialogH: number;
  card: BoxRect;
  spot: BoxRect | null;
  nav: BoxRect | null;
}

const CARD_HEIGHT = 132;
const CARD_BOTTOM = 20;
const CARD_MAX_WIDTH = 496;
const CARD_MIN_WIDTH = 360;

function TourIllustration({ stepId }: { stepId: SettingsTourStep["id"] }) {
  if (stepId === "general") {
    return (
      <svg
        viewBox="0 0 160 100"
        className="block h-[92px] w-[120px]"
        aria-hidden="true"
      >
        <rect width="160" height="100" rx="10" fill="var(--tour-illus-bg)" />
        <circle
          cx="62"
          cy="50"
          r="24"
          fill="var(--tour-illus-surface)"
          stroke="var(--tour-illus-stroke)"
          strokeWidth="1.6"
        />
        <path
          d="M62 36 V50 L72 56"
          fill="none"
          stroke="var(--text-primary)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M92 50 H110"
          stroke="var(--accent-beacon)"
          strokeWidth="1.6"
          strokeDasharray="3 3"
          strokeLinecap="round"
        />
        <rect
          x="115"
          y="28"
          width="22"
          height="44"
          rx="10"
          fill="var(--tour-illus-surface)"
          stroke="var(--accent-beacon)"
          strokeWidth="1.8"
        />
        <line
          x1="122"
          y1="39"
          x2="122"
          y2="61"
          stroke="var(--accent-beacon)"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (stepId === "ai") {
    return (
      <svg
        viewBox="0 0 160 100"
        className="block h-[92px] w-[120px]"
        aria-hidden="true"
      >
        <rect width="160" height="100" rx="10" fill="var(--tour-illus-bg)" />
        <rect
          x="24"
          y="24"
          width="50"
          height="52"
          rx="11"
          fill="var(--tour-illus-surface)"
          stroke="var(--tour-illus-stroke)"
          strokeWidth="1.4"
        />
        <path
          d="M49 35 C49 44 52 47 61 47 C52 47 49 50 49 59 C49 50 46 47 37 47 C46 47 49 44 49 35 Z"
          fill="var(--accent-beacon)"
        />
        <rect
          x="86"
          y="24"
          width="50"
          height="52"
          rx="11"
          fill="var(--tour-illus-surface)"
          stroke="var(--tour-illus-stroke)"
          strokeWidth="1.4"
        />
        <line x1="99" y1="45" x2="99" y2="55" stroke="var(--text-primary)" strokeWidth="2.4" strokeLinecap="round" />
        <line x1="105" y1="39" x2="105" y2="61" stroke="var(--accent-beacon)" strokeWidth="2.4" strokeLinecap="round" />
        <line x1="111" y1="35" x2="111" y2="65" stroke="var(--accent-beacon)" strokeWidth="2.4" strokeLinecap="round" />
        <line x1="117" y1="41" x2="117" y2="59" stroke="var(--accent-beacon)" strokeWidth="2.4" strokeLinecap="round" />
        <line x1="123" y1="46" x2="123" y2="54" stroke="var(--text-primary)" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
    );
  }

  if (stepId === "export") {
    return (
      <svg
        viewBox="0 0 160 100"
        className="block h-[92px] w-[120px]"
        aria-hidden="true"
      >
        <rect width="160" height="100" rx="10" fill="var(--tour-illus-bg)" />
        <rect
          x="22"
          y="26"
          width="44"
          height="48"
          rx="8"
          fill="var(--tour-illus-surface)"
          stroke="var(--tour-illus-stroke)"
          strokeWidth="1.4"
        />
        <line x1="31" y1="40" x2="55" y2="40" stroke="var(--text-primary)" strokeWidth="2.2" strokeLinecap="round" opacity="0.7" />
        <line x1="31" y1="50" x2="52" y2="50" stroke="var(--tour-illus-stroke)" strokeWidth="2" strokeLinecap="round" />
        <line x1="31" y1="59" x2="46" y2="59" stroke="var(--tour-illus-stroke)" strokeWidth="2" strokeLinecap="round" />
        <path
          d="M72 50 H88 M84 45 L89 50 L84 55"
          fill="none"
          stroke="var(--accent-save)"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <rect
          x="96"
          y="26"
          width="44"
          height="48"
          rx="8"
          fill="var(--accent-save-bg)"
          stroke="var(--status-exported-border)"
          strokeWidth="1.5"
        />
        <text
          x="118"
          y="55"
          textAnchor="middle"
          fontSize="13"
          fontWeight="700"
          fontFamily="var(--font-mono)"
          fill="var(--accent-save)"
        >
          .md
        </text>
      </svg>
    );
  }

  if (stepId === "external") {
    return (
      <svg
        viewBox="0 0 160 100"
        className="block h-[92px] w-[120px]"
        aria-hidden="true"
      >
        <rect width="160" height="100" rx="10" fill="var(--tour-illus-bg)" />
        <rect x="22" y="34" width="32" height="36" rx="6" fill="var(--tour-illus-soft)" />
        <rect
          x="18"
          y="28"
          width="32"
          height="36"
          rx="6"
          fill="var(--tour-illus-surface)"
          stroke="var(--tour-illus-stroke)"
          strokeWidth="1.4"
        />
        <line x1="25" y1="40" x2="43" y2="40" stroke="var(--accent-beacon)" strokeWidth="2.2" strokeLinecap="round" />
        <line x1="25" y1="49" x2="40" y2="49" stroke="var(--tour-illus-stroke)" strokeWidth="2" strokeLinecap="round" />
        <path
          d="M55 48 H66 M94 48 H104 M100 44 L105 48 L100 52"
          fill="none"
          stroke="var(--accent-save)"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <rect
          x="66"
          y="36"
          width="28"
          height="24"
          rx="7"
          fill="var(--accent-save-bg)"
          stroke="var(--status-exported-border)"
          strokeWidth="1.4"
        />
        <text x="80" y="51.5" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="var(--accent-save)">
          只读
        </text>
        <rect
          x="108"
          y="26"
          width="34"
          height="44"
          rx="8"
          fill="var(--tour-illus-surface)"
          stroke="var(--status-ready-border)"
          strokeWidth="1.5"
        />
        <text
          x="125"
          y="53"
          textAnchor="middle"
          fontSize="14"
          fontWeight="700"
          fontFamily="var(--font-mono)"
          fill="var(--accent-beacon)"
        >
          &gt;_
        </text>
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 160 100"
      className="block h-[92px] w-[120px]"
      aria-hidden="true"
    >
      <rect width="160" height="100" rx="10" fill="var(--tour-illus-bg)" />
      <rect
        x="22"
        y="24"
        width="116"
        height="23"
        rx="6.5"
        fill="var(--tour-illus-surface)"
        stroke="var(--status-ready-border)"
        strokeWidth="1.4"
      />
      <text
        x="80"
        y="39"
        textAnchor="middle"
        fontSize="10.5"
        fontWeight="600"
        fontFamily="var(--font-mono)"
        fill="var(--accent-beacon)"
      >
        右 Alt × 2
      </text>
      <rect
        x="22"
        y="54"
        width="116"
        height="23"
        rx="6.5"
        fill="var(--tour-illus-surface)"
        stroke="var(--tour-illus-stroke)"
        strokeWidth="1.3"
      />
      <text
        x="80"
        y="69"
        textAnchor="middle"
        fontSize="10.5"
        fontWeight="600"
        fill="var(--text-primary)"
      >
        点击屏幕右缘
      </text>
    </svg>
  );
}

interface SettingsTourOverlayProps {
  dialogRef: RefObject<HTMLDivElement | null>;
  scrollRef: RefObject<HTMLDivElement | null>;
  currentSection: SettingsSection;
  stepIndex: number;
  onChangeStep: (nextIndex: number) => void;
  onSyncSection: (section: SettingsSection) => void;
  onClose: () => void;
}

export function SettingsTourOverlay({
  dialogRef,
  scrollRef,
  currentSection,
  stepIndex,
  onChangeStep,
  onSyncSection,
  onClose,
}: SettingsTourOverlayProps) {
  const uid = useId().replace(/:/g, "");
  const maskId = `qb-tour-mask-${uid}`;
  const arrowId = `qb-tour-arrow-${uid}`;
  const step = SETTINGS_TOUR_STEPS[stepIndex] ?? SETTINGS_TOUR_STEPS[0];
  const isFirst = stepIndex <= 0;
  const isLast = stepIndex >= SETTINGS_TOUR_STEPS.length - 1;

  const [layout, setLayout] = useState<TourLayout | null>(null);

  // 确保底层设置页同步切到当前导览步骤对应的分组
  useEffect(() => {
    if (currentSection !== step.section) {
      onSyncSection(step.section);
    }
  }, [currentSection, onSyncSection, step.section]);

  const measureLayout = useCallback(
    (autoScroll: boolean) => {
      const dialogEl = dialogRef.current;
      const scrollEl = scrollRef.current;
      if (!dialogEl || !scrollEl) return;

      const dialogRect = dialogEl.getBoundingClientRect();
      if (dialogRect.width <= 0 || dialogRect.height <= 0) return;

      const asideEl = dialogEl.querySelector<HTMLElement>("aside");
      const asideW = asideEl ? asideEl.getBoundingClientRect().width : 186;
      const rightPaneW = Math.max(CARD_MIN_WIDTH, dialogRect.width - asideW);
      const cardW = Math.min(CARD_MAX_WIDTH, Math.max(CARD_MIN_WIDTH, rightPaneW - 40));
      const cardX = asideW + (rightPaneW - cardW) / 2;
      const cardY = Math.max(16, dialogRect.height - CARD_BOTTOM - CARD_HEIGHT);
      const card: BoxRect = { x: cardX, y: cardY, w: cardW, h: CARD_HEIGHT };

      const scrollRect = scrollEl.getBoundingClientRect();
      const safeTop = scrollRect.top - dialogRect.top;
      const safeBottom = cardY - 18;

      const targetEl = dialogEl.querySelector<HTMLElement>(`[data-tour-target="${step.targetId}"]`);
      if (targetEl && autoScroll) {
        const rawTargetRect = targetEl.getBoundingClientRect();
        const targetRelTop = rawTargetRect.top - scrollRect.top + scrollEl.scrollTop;
        const targetTopInDialog = rawTargetRect.top - dialogRect.top;
        const targetBottomInDialog = rawTargetRect.bottom - dialogRect.top;
        if (targetTopInDialog < safeTop + 4 || targetBottomInDialog > safeBottom) {
          scrollEl.scrollTop = Math.max(0, targetRelTop - 10);
        }
      }

      let spot: BoxRect | null = null;
      if (targetEl) {
        const tRect = targetEl.getBoundingClientRect();
        const padX = 12;
        const padY = 4;
        const left = Math.max(asideW + 10, tRect.left - dialogRect.left - padX);
        const right = Math.min(dialogRect.width - 10, tRect.right - dialogRect.left + padX);
        const top = Math.max(safeTop + 4, tRect.top - dialogRect.top - padY);
        const bottom = Math.min(cardY - 12, tRect.bottom - dialogRect.top + padY);
        if (right > left + 20 && bottom > top + 20) {
          spot = { x: left, y: top, w: right - left, h: bottom - top };
        }
      }

      let nav: BoxRect | null = null;
      const navEl = dialogEl.querySelector<HTMLElement>(`[data-tour-nav="${step.section}"]`);
      if (navEl) {
        const nRect = navEl.getBoundingClientRect();
        nav = {
          x: nRect.left - dialogRect.left,
          y: nRect.top - dialogRect.top,
          w: nRect.width,
          h: nRect.height,
        };
      }

      setLayout({
        dialogW: dialogRect.width,
        dialogH: dialogRect.height,
        card,
        spot,
        nav,
      });
    },
    [dialogRef, scrollRef, step.section, step.targetId],
  );

  useLayoutEffect(() => {
    if (currentSection !== step.section) return;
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
  }, [currentSection, measureLayout, step.section, step.targetId]);

  useEffect(() => {
    const dialogEl = dialogRef.current;
    const scrollEl = scrollRef.current;
    if (!dialogEl || !scrollEl) return;

    const handleSync = () => measureLayout(false);
    scrollEl.addEventListener("scroll", handleSync, { passive: true });
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(handleSync);
      observer.observe(dialogEl);
    }
    window.addEventListener("resize", handleSync);
    return () => {
      scrollEl.removeEventListener("scroll", handleSync);
      window.removeEventListener("resize", handleSync);
      observer?.disconnect();
    };
  }, [dialogRef, measureLayout, scrollRef]);

  const arrow = (() => {
    if (!layout?.spot) return null;
    const gap = layout.card.y - (layout.spot.y + layout.spot.h);
    if (gap < 14) return null;
    const cardCenterX = layout.card.x + layout.card.w / 2;
    const x = Math.min(
      layout.spot.x + layout.spot.w - 24,
      Math.max(layout.spot.x + 24, cardCenterX),
    );
    return {
      x,
      startY: layout.card.y,
      endY: layout.spot.y + layout.spot.h + 5,
    };
  })();

  return (
    <div
      data-settings-tour="true"
      data-tour-step={step.id}
      role="region"
      aria-label="设置导览"
      className="absolute inset-0 z-40"
    >
      {/* 柔和暗幕 + SVG 精准挖孔与同帧暖琥珀高亮框（零动画错位分离） */}
      {layout && (
        <svg
          width={layout.dialogW}
          height={layout.dialogH}
          viewBox={`0 0 ${layout.dialogW} ${layout.dialogH}`}
          className="pointer-events-none absolute inset-0"
          aria-hidden="true"
        >
          <defs>
            <mask id={maskId}>
              <rect width={layout.dialogW} height={layout.dialogH} fill="#ffffff" />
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
              {layout.nav && (
                <rect
                  x={layout.nav.x}
                  y={layout.nav.y}
                  width={layout.nav.w}
                  height={layout.nav.h}
                  rx="8"
                  fill="#000000"
                />
              )}
            </mask>
            <marker
              id={arrowId}
              markerWidth="8"
              markerHeight="8"
              refX="6"
              refY="4"
              orient="auto"
            >
              <path
                d="M1 1 L7 4 L1 7"
                fill="none"
                stroke="var(--accent-beacon)"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </marker>
          </defs>
          <rect
            width={layout.dialogW}
            height={layout.dialogH}
            fill="var(--tour-scrim)"
            mask={`url(#${maskId})`}
          />
          {layout.spot && (
            <>
              <rect
                x={layout.spot.x - 2}
                y={layout.spot.y - 2}
                width={layout.spot.w + 4}
                height={layout.spot.h + 4}
                rx="13"
                fill="none"
                stroke="var(--accent-beacon-glow)"
                strokeWidth="4"
              />
              <rect
                data-tour-spotlight="true"
                x={layout.spot.x}
                y={layout.spot.y}
                width={layout.spot.w}
                height={layout.spot.h}
                rx="11"
                fill="none"
                stroke="var(--accent-beacon)"
                strokeWidth="1.5"
              />
            </>
          )}
          {arrow && (
            <>
              <line
                x1={arrow.x}
                y1={arrow.startY}
                x2={arrow.x}
                y2={arrow.endY}
                stroke="var(--accent-beacon)"
                strokeWidth="1.8"
                strokeDasharray="3.5 3"
                markerEnd={`url(#${arrowId})`}
              />
              <circle cx={arrow.x} cy={arrow.startY} r="3" fill="var(--accent-beacon)" />
            </>
          )}
        </svg>
      )}

      {/* 固定位置底中精简浮卡（全程坐标纹丝不动） */}
      {layout && (
        <div
          data-tour-card="true"
          className="absolute flex items-center gap-4 rounded-[14px] px-[18px] py-4"
          style={{
            left: `${layout.card.x}px`,
            top: `${layout.card.y}px`,
            width: `${layout.card.w}px`,
            height: `${layout.card.h}px`,
            backgroundColor: "var(--bg-elevated)",
            border: "1px solid var(--border-float)",
            boxShadow: "var(--tour-card-shadow)",
          }}
        >
          {/* 左侧极简示意小图 */}
          <div
            key={`illus-${step.id}`}
            className="qb-tour-content shrink-0 overflow-hidden rounded-[10px]"
            style={{ border: "1px solid var(--border-hairline)" }}
          >
            <TourIllustration stepId={step.id} />
          </div>

          {/* 右侧直白短文案 + 绝对固定坐标的翻页行 */}
          <div className="flex h-full min-w-0 flex-1 flex-col justify-between">
            <div key={`copy-${step.id}`} className="qb-tour-content">
              <div className="flex items-center justify-between gap-2">
                <div
                  className="truncate text-[14px] font-semibold leading-[1.3]"
                  style={{ color: "var(--text-primary)" }}
                >
                  {step.title}
                </div>
                <button
                  type="button"
                  data-tour-skip="true"
                  onClick={onClose}
                  className="shrink-0 cursor-pointer border-0 bg-transparent p-0 text-[11.5px] transition-opacity hover:opacity-80"
                  style={{ color: "var(--text-muted)" }}
                >
                  跳过
                </button>
              </div>
              <p
                className="mt-1.5 mb-0 text-[12px] leading-[1.52]"
                style={{ color: "var(--text-secondary)" }}
              >
                {step.desc}
              </p>
            </div>

            <div className="flex items-center justify-between">
              <span
                className="qb-mono text-[11.5px]"
                style={{ color: "var(--text-settings-muted)" }}
              >
                {stepIndex + 1} / {SETTINGS_TOUR_STEPS.length}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-tour-prev="true"
                  disabled={isFirst}
                  onClick={() => onChangeStep(stepIndex - 1)}
                  className="qb-ctrl-btn h-[28px] px-2.5 text-[12px] disabled:cursor-not-allowed disabled:opacity-35"
                >
                  上一页
                </button>
                <button
                  type="button"
                  data-tour-next="true"
                  onClick={() => {
                    if (isLast) {
                      onClose();
                    } else {
                      onChangeStep(stepIndex + 1);
                    }
                  }}
                  className="h-[28px] cursor-pointer rounded-[7px] border-0 px-3.5 text-[12px] font-semibold transition-opacity hover:opacity-90"
                  style={{
                    backgroundColor: "var(--btn-send-bg)",
                    color: "var(--btn-send-fg)",
                  }}
                >
                  {isLast ? "知道了" : "下一页"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
