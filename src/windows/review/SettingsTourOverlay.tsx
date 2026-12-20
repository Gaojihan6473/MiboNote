import {
  TourBlurBackdrop,
  TourCard,
  TourLink,
  TOUR_HEIGHT,
  TOUR_WIDTH,
  type TourBox as BoxRect,
} from "./TourCard";
import { useCallback, useEffect, useId, useLayoutEffect, useState, type RefObject } from "react";
import type { SettingsSection } from "./SettingsTabView";

export interface SettingsTourStep {
  id: "shortcuts" | "ai" | "general" | "external" | "export";
  section: SettingsSection;
  targetId: string;
  title: string;
  desc: string;
}

export const SETTINGS_TOUR_STEPS: readonly SettingsTourStep[] = [
  {
    id: "shortcuts",
    section: "shortcuts",
    targetId: "shortcuts-capture",
    title: "随时打开记录框",
    desc: "双击右 Alt 或点击屏幕右缘小图标即可记录；先选中文字会自动带入。",
  },
  {
    id: "ai",
    section: "ai",
    targetId: "ai-model",
    title: "配置 AI 自动整理（可选）",
    desc: "填写模型密钥后，系统会为每条记录自动总结重点并生成标签。",
  },
  {
    id: "general",
    section: "general",
    targetId: "reminder",
    title: "设定回看提醒时间",
    desc: "选择固定时段或延迟提醒，到点时屏幕右缘小图标会亮灯提示翻看草稿。",
  },
  {
    id: "external",
    section: "external",
    targetId: "external-cli",
    title: "让外部 AI 读取记录（可选）",
    desc: "开启并勾选可读范围，再添加命令并复制引导发给本机 AI，仅支持只读查看。",
  },
  {
    id: "export",
    section: "export",
    targetId: "export-dir",
    title: "导出为 Markdown 笔记",
    desc: "选定本地文件夹（支持 Obsidian），在任意记录中点击「导出」即可保存。",
  },
];

interface TourLayout {
  dialogW: number;
  dialogH: number;
  asideW: number;
  card: BoxRect;
  spot: BoxRect | null;
  nav: BoxRect | null;
}

const CARD_MIN_WIDTH = 360;

function TourIllustration({ stepId }: { stepId: SettingsTourStep["id"] }) {
  if (stepId === "shortcuts") {
    return (
      <svg viewBox="0 0 120 92" className="block h-[72px] w-[94px]" aria-hidden="true">
        <rect
          x="14"
          y="24"
          width="54"
          height="40"
          rx="9"
          fill="var(--tour-illus-surface)"
          stroke="var(--accent-beacon)"
          strokeWidth="1.8"
        />
        <text
          x="41"
          y="49"
          textAnchor="middle"
          fontSize="14"
          fontWeight="700"
          fontFamily="var(--font-mono)"
          fill="var(--accent-beacon)"
        >
          Alt
        </text>
        <circle cx="80" cy="44" r="2.2" fill="var(--tour-illus-stroke)" />
        <rect
          x="90"
          y="22"
          width="16"
          height="44"
          rx="8"
          fill="var(--tour-illus-surface)"
          stroke="var(--accent-beacon)"
          strokeWidth="1.8"
        />
        <line
          x1="95"
          y1="33"
          x2="95"
          y2="55"
          stroke="var(--accent-beacon)"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (stepId === "ai") {
    return (
      <svg viewBox="0 0 120 92" className="block h-[72px] w-[94px]" aria-hidden="true">
        <rect
          x="26"
          y="14"
          width="68"
          height="64"
          rx="14"
          fill="var(--tour-illus-surface)"
          stroke="var(--status-ready-border)"
          strokeWidth="1.6"
        />
        <path
          d="M60 26 C60 40 65 46 79 46 C65 46 60 52 60 66 C60 52 55 46 41 46 C55 46 60 40 60 26 Z"
          fill="var(--accent-beacon)"
        />
        <circle cx="80" cy="28" r="2.5" fill="var(--accent-beacon)" opacity="0.55" />
      </svg>
    );
  }

  if (stepId === "general") {
    return (
      <svg viewBox="0 0 120 92" className="block h-[72px] w-[94px]" aria-hidden="true">
        <circle
          cx="44"
          cy="46"
          r="22"
          fill="var(--tour-illus-surface)"
          stroke="var(--tour-illus-stroke)"
          strokeWidth="1.7"
        />
        <path
          d="M44 33 V46 L53 51"
          fill="none"
          stroke="var(--text-primary)"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M71 46 H84"
          stroke="var(--accent-beacon)"
          strokeWidth="1.8"
          strokeDasharray="3 3"
          strokeLinecap="round"
        />
        <rect
          x="89"
          y="25"
          width="18"
          height="42"
          rx="9"
          fill="var(--tour-illus-surface)"
          stroke="var(--accent-beacon)"
          strokeWidth="1.8"
        />
        <line
          x1="95"
          y1="36"
          x2="95"
          y2="56"
          stroke="var(--accent-beacon)"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (stepId === "external") {
    return (
      <svg viewBox="0 0 120 92" className="block h-[72px] w-[94px]" aria-hidden="true">
        <rect
          x="14"
          y="22"
          width="34"
          height="48"
          rx="8"
          fill="var(--tour-illus-surface)"
          stroke="var(--tour-illus-stroke)"
          strokeWidth="1.5"
        />
        <line
          x1="22"
          y1="36"
          x2="40"
          y2="36"
          stroke="var(--text-primary)"
          strokeWidth="2.2"
          strokeLinecap="round"
          opacity="0.72"
        />
        <line
          x1="22"
          y1="47"
          x2="37"
          y2="47"
          stroke="var(--tour-illus-stroke)"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <line
          x1="22"
          y1="57"
          x2="33"
          y2="57"
          stroke="var(--tour-illus-stroke)"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M53 46 H67 M63 41 L68 46 L63 51"
          fill="none"
          stroke="var(--accent-save)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <rect
          x="72"
          y="22"
          width="36"
          height="48"
          rx="8"
          fill="var(--tour-illus-surface)"
          stroke="var(--status-ready-border)"
          strokeWidth="1.6"
        />
        <path
          d="M80 39 L86 44 L80 49"
          fill="none"
          stroke="var(--accent-beacon)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <line
          x1="89"
          y1="49"
          x2="99"
          y2="49"
          stroke="var(--accent-beacon)"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M97 29 C97 33 98.5 34.5 102.5 34.5 C98.5 34.5 97 36 97 40 C97 36 95.5 34.5 91.5 34.5 C95.5 34.5 97 33 97 29 Z"
          fill="var(--accent-beacon)"
          opacity="0.78"
        />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 120 92" className="block h-[72px] w-[94px]" aria-hidden="true">
      <rect
        x="14"
        y="22"
        width="34"
        height="48"
        rx="8"
        fill="var(--tour-illus-surface)"
        stroke="var(--tour-illus-stroke)"
        strokeWidth="1.5"
      />
      <line
        x1="22"
        y1="36"
        x2="40"
        y2="36"
        stroke="var(--text-primary)"
        strokeWidth="2.2"
        strokeLinecap="round"
        opacity="0.72"
      />
      <line
        x1="22"
        y1="47"
        x2="37"
        y2="47"
        stroke="var(--tour-illus-stroke)"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M53 46 H67 M63 41 L68 46 L63 51"
        fill="none"
        stroke="var(--accent-save)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        x="72"
        y="22"
        width="36"
        height="48"
        rx="8"
        fill="var(--accent-save-bg)"
        stroke="var(--status-exported-border)"
        strokeWidth="1.6"
      />
      <text
        x="90"
        y="51"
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
  const step = SETTINGS_TOUR_STEPS[stepIndex] ?? SETTINGS_TOUR_STEPS[0];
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
      const cardW = Math.min(TOUR_WIDTH, Math.max(CARD_MIN_WIDTH, rightPaneW - 40));
      const cardX = asideW + (rightPaneW - cardW) / 2;
      const cardY = Math.min(286, dialogRect.height - 20 - TOUR_HEIGHT);
      const card: BoxRect = { x: cardX, y: cardY, w: cardW, h: TOUR_HEIGHT };

      const scrollRect = scrollEl.getBoundingClientRect();
      const safeTop = scrollRect.top - dialogRect.top;
      const safeBottom = cardY - 22;

      const targetEl = dialogEl.querySelector<HTMLElement>(`[data-tour-target="${step.targetId}"]`);
      if (targetEl && autoScroll) {
        const rawTargetRect = targetEl.getBoundingClientRect();
        const targetRelTop = rawTargetRect.top - scrollRect.top + scrollEl.scrollTop;
        // 提醒方式展开后高度会变，保持分段按钮的顶边不动，避免连续点击落空。
        const available = safeBottom - safeTop;
        const inset = step.id === "general" ? 8 : Math.max(8, available - rawTargetRect.height);
        scrollEl.scrollTop = Math.max(0, targetRelTop - inset);
      }

      let spot: BoxRect | null = null;
      if (targetEl) {
        const tRect = targetEl.getBoundingClientRect();
        const padX = 12;
        const padY = 4;
        const left = Math.max(asideW + 10, tRect.left - dialogRect.left - padX);
        const right = Math.min(dialogRect.width - 10, tRect.right - dialogRect.left + padX);
        const top = Math.max(safeTop + 4, tRect.top - dialogRect.top - padY);
        const bottom = Math.min(cardY - 18, tRect.bottom - dialogRect.top + padY);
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
        asideW,
        card,
        spot,
        nav,
      });
    },
    [dialogRef, scrollRef, step.id, step.section, step.targetId],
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
      observer = new ResizeObserver(() => measureLayout(true));
      const target = dialogEl.querySelector(`[data-tour-target="${step.targetId}"]`);
      if (target) observer.observe(target);
      observer.observe(dialogEl);
    }
    window.addEventListener("resize", handleSync);
    return () => {
      scrollEl.removeEventListener("scroll", handleSync);
      window.removeEventListener("resize", handleSync);
      observer?.disconnect();
    };
  }, [currentSection, dialogRef, measureLayout, scrollRef, step.targetId]);

  return (
    <div
      data-settings-tour="true"
      data-tour-step={step.id}
      role="region"
      aria-label="设置导览"
      className="absolute inset-0 z-40"
    >
      {/* 轻柔焦暗幕（右侧内容区围绕聚光孔柔焦，左侧导航保持清晰）+ SVG 精准挖孔与暖琥珀高亮框 */}
      {layout && (
        <>
          <TourBlurBackdrop
            width={layout.dialogW}
            height={layout.dialogH}
            spot={layout.spot}
            offsetX={layout.asideW}
          />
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
            </defs>
            <rect
              width={layout.dialogW}
              height={layout.dialogH}
              fill="var(--tour-scrim)"
              mask={`url(#${maskId})`}
            />
            {layout.spot && <TourLink card={layout.card} spot={layout.spot} anchor="settings" />}
          </svg>
        </>
      )}

      {layout && (
        <TourCard
          box={layout.card}
          steps={SETTINGS_TOUR_STEPS}
          index={stepIndex}
          onChange={onChangeStep}
          onClose={onClose}
        >
          <TourIllustration stepId={step.id} />
        </TourCard>
      )}
    </div>
  );
}
