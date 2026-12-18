import {
  Check,
  ChevronUp,
  Copy,
  FolderInput,
  Plus,
  RotateCcw,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type {
  BatchCopyMode,
  BeaconRecordItem,
  DrawerGroupItem,
} from "../../shared/types";
import type { DrawerBucket } from "./DrawerGroupRail";
import { getPrimaryQuestionTitle } from "./helpers";

type DockPopover = "picked" | "copy" | "move" | null;

const BATCH_COPY_MODE_STORAGE_KEY = "mibo.batchCopyMode";

function loadDefaultCopyMode(): BatchCopyMode {
  try {
    const raw = window.localStorage.getItem(BATCH_COPY_MODE_STORAGE_KEY);
    if (raw === "raw" || raw === "context") return raw;
  } catch {
    // 忽略受限环境下的存储读取异常
  }
  return "context";
}

function saveDefaultCopyMode(mode: BatchCopyMode): void {
  try {
    window.localStorage.setItem(BATCH_COPY_MODE_STORAGE_KEY, mode);
  } catch {
    // 忽略受限环境下的存储写入异常
  }
}

interface MiniCardPalette {
  bg: string;
  border: string;
  accent: string;
}

interface BatchSelectionDockProps {
  inTrash: boolean;
  selectedRecords: BeaconRecordItem[];
  otherBucketSelectedCount: number;
  drawerGroups: DrawerGroupItem[];
  resolveRecordBucket: (rec: BeaconRecordItem) => DrawerBucket;
  busy: boolean;
  onRemoveSelectedId: (id: number) => void;
  onClearSelection: () => void;
  onBatchCopy: (mode: BatchCopyMode) => Promise<void>;
  onBatchMoveToDraft: () => Promise<void>;
  onBatchMoveToGroup: (groupId: number | null, label: string) => Promise<void>;
  onBatchCreateGroup: () => Promise<void>;
  onBatchToggleStar: (nextStarred: boolean) => Promise<void>;
  onBatchTrash: () => Promise<void>;
  onBatchRestoreFromTrash: () => Promise<void>;
  onBatchPermanentlyDelete: () => Promise<void>;
}

export function BatchSelectionDock({
  inTrash,
  selectedRecords,
  otherBucketSelectedCount,
  drawerGroups,
  resolveRecordBucket,
  busy,
  onRemoveSelectedId,
  onClearSelection,
  onBatchCopy,
  onBatchMoveToDraft,
  onBatchMoveToGroup,
  onBatchCreateGroup,
  onBatchToggleStar,
  onBatchTrash,
  onBatchRestoreFromTrash,
  onBatchPermanentlyDelete,
}: BatchSelectionDockProps) {
  const [openPopover, setOpenPopover] = useState<DockPopover>(null);
  const [confirmPurge, setConfirmPurge] = useState(false);
  const [defaultCopyMode, setDefaultCopyMode] = useState<BatchCopyMode>(loadDefaultCopyMode);
  const dockRef = useRef<HTMLDivElement | null>(null);

  const count = selectedRecords.length;
  const allStarred = count > 0 && selectedRecords.every((r) => r.starredAt !== null);

  // 点击浮岛外部或按 Esc 优先关闭子菜单
  useEffect(() => {
    if (!openPopover && !confirmPurge) return;
    const onPointerDown = (e: PointerEvent) => {
      if (e.target instanceof Node && dockRef.current && !dockRef.current.contains(e.target)) {
        setOpenPopover(null);
        setConfirmPurge(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setOpenPopover(null);
        setConfirmPurge(false);
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [confirmPurge, openPopover]);

  useEffect(() => {
    if (selectedRecords.length === 0) setOpenPopover(null);
    // 键盘改选或后台刷新后须重新核对永久删除范围。
    setConfirmPurge(false);
  }, [selectedRecords]);

  if (count === 0) return null;

  const groupMap = new Map<number, DrawerGroupItem>();
  for (const g of drawerGroups) groupMap.set(g.id, g);

  const describeBucket = (
    rec: BeaconRecordItem,
  ): { name: string; color: string; mini: MiniCardPalette } => {
    const bucket = resolveRecordBucket(rec);
    if (bucket === "draft") {
      return {
        name: "草稿",
        color: "var(--accent-beacon)",
        mini: {
          bg: "var(--drawer-draft-base)",
          border: "var(--drawer-draft-bd-hi)",
          accent: "var(--accent-beacon)",
        },
      };
    }
    if (bucket === "unfiled") {
      return {
        name: "未分组",
        color: "var(--text-muted)",
        mini: {
          bg: "var(--drawer-neutral-base)",
          border: "var(--drawer-neutral-bd-hi)",
          accent: "var(--drawer-neutral-ac)",
        },
      };
    }
    const group = groupMap.get(bucket);
    if (group) {
      return {
        name: group.name,
        color: `var(--drawer-${group.palette}-ac)`,
        mini: {
          bg: `var(--drawer-${group.palette}-base)`,
          border: `var(--drawer-${group.palette}-bd-hi)`,
          accent: `var(--drawer-${group.palette}-ac)`,
        },
      };
    }
    return {
      name: "未分组",
      color: "var(--text-muted)",
      mini: {
        bg: "var(--drawer-neutral-base)",
        border: "var(--drawer-neutral-bd-hi)",
        accent: "var(--drawer-neutral-ac)",
      },
    };
  };

  // 构建微缩纸卡叠（最多 3 层，优先展示跨组的不同纸色，最顶层对应首条所选记录）
  const miniLayers: MiniCardPalette[] = (() => {
    if (inTrash) {
      const trashCard: MiniCardPalette = {
        bg: "var(--drawer-trash-card-bg)",
        border: "var(--drawer-trash-card-bd)",
        accent: "var(--text-muted)",
      };
      return count === 1 ? [trashCard] : [trashCard, trashCard];
    }
    const ordered: MiniCardPalette[] = [];
    const seenKeys = new Set<string>();
    for (const rec of selectedRecords) {
      const bucketKey = String(resolveRecordBucket(rec));
      if (!seenKeys.has(bucketKey)) {
        seenKeys.add(bucketKey);
        ordered.push(describeBucket(rec).mini);
        if (ordered.length >= 3) break;
      }
    }
    const targetCount = Math.min(count, 3);
    while (ordered.length < targetCount) {
      ordered.push(ordered[ordered.length - 1]);
    }
    // 反转使第 1 条记录落在最上层纸卡
    return ordered.reverse();
  })();

  const firstTitle = getPrimaryQuestionTitle(
    selectedRecords[0].rawInput,
    selectedRecords[0].restoredQuestion,
    selectedRecords[0].contextText,
    Boolean(selectedRecords[0].imagePath),
  );

  const handleSelectCopyMode = (mode: BatchCopyMode) => {
    setDefaultCopyMode(mode);
    saveDefaultCopyMode(mode);
    setOpenPopover(null);
    void onBatchCopy(mode);
  };

  const copyLabel = defaultCopyMode === "context" ? "复制上下文" : "复制原话";

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-4 z-30 flex justify-center px-4">
      <div
        ref={dockRef}
        role="toolbar"
        aria-label="批量操作栏"
        data-batch-dock="true"
        className="qb-batch-dock pointer-events-auto relative inline-flex max-w-full flex-wrap items-center gap-0.5 rounded-[14px] py-1.5 pr-1.5 pl-2"
      >
        {/* 左侧：微缩纸卡叠 + 计数与可核对的清单 */}
        <div className="relative">
          <button
            type="button"
            data-batch-picked-trigger="true"
            aria-expanded={openPopover === "picked"}
            data-active={openPopover === "picked" ? "true" : undefined}
            disabled={busy}
            onClick={() => {
              setConfirmPurge(false);
              setOpenPopover((prev) => (prev === "picked" ? null : "picked"));
            }}
            className="qb-batch-btn !h-[32px] !gap-2 !rounded-[9px] !px-2 text-left disabled:cursor-default disabled:opacity-100 disabled:hover:bg-transparent"
            style={{ color: "var(--text-primary)" }}
            title="查看或移出已选记录（按选择顺序）"
          >
            <span className="qb-batch-mini-stack" aria-hidden="true">
              {miniLayers.map((layer, index) => {
                const isTop = index === miniLayers.length - 1;
                const total = miniLayers.length;
                const offsetX =
                  total === 1 ? 3 : total === 2 ? (index === 0 ? 1 : 4.5) : index * 2.5;
                const offsetY = total === 1 ? 1 : index * 0.8;
                const rotate =
                  total === 1
                    ? 0
                    : total === 2
                      ? index === 0
                        ? -6
                        : 1
                      : index === 0
                        ? -7
                        : index === 1
                          ? 2
                          : 0;
                return (
                  <span
                    key={index}
                    className="qb-batch-mini-card"
                    style={{
                      left: `${offsetX}px`,
                      top: `${offsetY}px`,
                      transform: rotate !== 0 ? `rotate(${rotate}deg)` : undefined,
                      backgroundColor: layer.bg,
                      borderColor: layer.border,
                      borderStyle: inTrash ? "dashed" : "solid",
                    }}
                  >
                    {isTop && (
                      <>
                        <span
                          className="mx-auto mt-[4px] block h-[2px] w-[8px] rounded-full opacity-75"
                          style={{ backgroundColor: layer.accent }}
                        />
                        <span
                          className="mx-auto mt-[2.5px] block h-[1.5px] w-[10px] rounded-full opacity-40"
                          style={{ backgroundColor: "var(--text-muted)" }}
                        />
                      </>
                    )}
                  </span>
                );
              })}
            </span>

            <span className="inline-flex min-w-0 items-center gap-1.5 text-[12px]">
              <span className="whitespace-nowrap font-semibold" style={{ color: "var(--text-primary)" }}>
                已选{" "}
                <span data-batch-count="true" className="qb-mono">
                  {count}
                </span>{" "}
                {inTrash ? "条废稿" : "条"}
              </span>
              {!inTrash && (
                <span
                  className="max-w-[128px] truncate text-[12px] font-normal"
                  style={{ color: "var(--text-muted)" }}
                >
                  {otherBucketSelectedCount > 0
                    ? `含跨组 ${otherBucketSelectedCount}`
                    : firstTitle}
                </span>
              )}
            </span>

            <ChevronUp
              size={11.5}
              style={{
                color: "var(--text-muted)",
                transform: openPopover === "picked" ? "rotate(180deg)" : undefined,
                transition: "transform 150ms var(--ease-snappy)",
              }}
            />
          </button>

          {openPopover === "picked" && (
            <div
              data-batch-picked-popover="true"
              className="qb-batch-popover qb-scroll absolute bottom-[44px] left-0 z-40 max-h-[260px] w-[320px] overflow-y-auto rounded-[11px] p-2 text-left"
            >
              <div
                className="mb-1 flex items-center justify-between py-0.5 pr-0.5 pl-2 text-[11px]"
                style={{ color: "var(--text-muted)" }}
              >
                <span>已选记录 · 按选择顺序</span>
                <button
                  type="button"
                  onClick={() => {
                    setOpenPopover(null);
                    onClearSelection();
                  }}
                  className="qb-batch-btn !h-[22px] !rounded-[6px] !px-1.5 !text-[11px]"
                >
                  取消全选
                </button>
              </div>
              <div className="space-y-1">
                {selectedRecords.map((rec, idx) => {
                  const bucketInfo = inTrash
                    ? { name: "废纸篓", color: "var(--text-muted)" }
                    : describeBucket(rec);
                  const title = getPrimaryQuestionTitle(
                    rec.rawInput,
                    rec.restoredQuestion,
                    rec.contextText,
                    Boolean(rec.imagePath),
                  );
                  return (
                    <div
                      key={rec.id}
                      className="flex items-start justify-between gap-2 rounded-[7px] px-2 py-1.5 hover:bg-[var(--bg-subtle)]"
                    >
                      <div className="min-w-0 flex-1">
                        <div
                          className="flex items-center gap-1.5 text-[10.5px]"
                          style={{ color: "var(--text-muted)" }}
                        >
                          <span
                            className="qb-mono font-semibold"
                            style={{ color: "var(--accent-beacon)" }}
                          >
                            {idx + 1}.
                          </span>
                          <span
                            aria-hidden="true"
                            className="h-[5px] w-[5px] shrink-0 rounded-full"
                            style={{ backgroundColor: bucketInfo.color }}
                          />
                          <span className="truncate">{bucketInfo.name}</span>
                        </div>
                        <div
                          className="truncate text-[12px] font-medium"
                          style={{ color: "var(--text-primary)" }}
                        >
                          {title}
                        </div>
                      </div>
                      <button
                        type="button"
                        aria-label={`取消选中第 ${idx + 1} 条`}
                        title="移出已选"
                        onClick={() => onRemoveSelectedId(rec.id)}
                        className="mt-0.5 inline-flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-[5px] border-0 bg-transparent hover:bg-[var(--bg-hover)]"
                        style={{ color: "var(--text-muted)" }}
                      >
                        <X size={11} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <span
          aria-hidden="true"
          className="mx-1 h-4 w-[1px] shrink-0"
          style={{ backgroundColor: "var(--border-hairline)" }}
        />

        {inTrash ? (
          <>
            <button
              type="button"
              data-batch-restore-btn="true"
              disabled={busy}
              onClick={() => void onBatchRestoreFromTrash()}
              className="qb-batch-btn !h-[32px] !rounded-[9px] !px-2.5"
              style={{ color: "var(--text-primary)" }}
            >
              <RotateCcw size={12.5} style={{ color: "var(--text-secondary)" }} />
              <span>恢复到草稿</span>
            </button>

            {confirmPurge ? (
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  data-batch-purge-confirm-btn="true"
                  disabled={busy}
                  onClick={() => {
                    setConfirmPurge(false);
                    void onBatchPermanentlyDelete();
                  }}
                  className="qb-transition inline-flex h-[32px] cursor-pointer items-center rounded-[9px] border-0 px-2.5 text-[12px] font-medium"
                  style={{
                    backgroundColor: "var(--accent-challenge)",
                    color: "#ffffff",
                  }}
                >
                  确认永久删除 {count} 条
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmPurge(false)}
                  className="qb-batch-btn !h-[32px] !rounded-[9px] !px-2"
                >
                  取消
                </button>
              </div>
            ) : (
              <button
                type="button"
                data-batch-purge-btn="true"
                disabled={busy}
                onClick={() => {
                  setOpenPopover(null);
                  setConfirmPurge(true);
                }}
                className="qb-batch-btn !h-[32px] !rounded-[9px] !px-2.5"
                data-tone="danger"
              >
                <Trash2 size={12.5} />
                <span>永久删除</span>
              </button>
            )}
          </>
        ) : (
          <>
            {/* 平权轻分体复制钮：左侧一键直出默认格式，右侧小箭头切换「上下文 / 原话」 */}
            <div className="relative">
              <div
                className="qb-batch-split inline-flex h-[32px] items-center overflow-hidden rounded-[9px]"
                data-active={openPopover === "copy" ? "true" : undefined}
              >
                <button
                  type="button"
                  data-batch-copy-direct="true"
                  disabled={busy}
                  onClick={() => {
                    setOpenPopover(null);
                    void onBatchCopy(defaultCopyMode);
                  }}
                  className="qb-batch-btn !h-full !rounded-none !rounded-l-[9px] !pr-2 !pl-2.5"
                  title={
                    defaultCopyMode === "context"
                      ? "按选取顺序一键复制上下文（含来源、选区与批注）"
                      : "按选取顺序一键仅复制原话"
                  }
                >
                  <Copy size={12.5} style={{ color: "var(--text-muted)" }} />
                  <span>{copyLabel}</span>
                </button>
                <span
                  aria-hidden="true"
                  className="h-3.5 w-[1px] shrink-0"
                  style={{ backgroundColor: "var(--border-hairline)" }}
                />
                <button
                  type="button"
                  data-batch-copy-trigger="true"
                  aria-label="切换复制格式"
                  aria-expanded={openPopover === "copy"}
                  disabled={busy}
                  onClick={() => setOpenPopover((prev) => (prev === "copy" ? null : "copy"))}
                  className="qb-batch-btn !h-full !w-[22px] !justify-center !rounded-none !rounded-r-[9px] !px-0"
                  title="切换复制格式（上下文 / 仅原话）"
                >
                  <ChevronUp
                    size={10.5}
                    style={{
                      color: "var(--text-muted)",
                      transform: openPopover === "copy" ? "rotate(180deg)" : undefined,
                      transition: "transform 150ms var(--ease-snappy)",
                    }}
                  />
                </button>
              </div>

              {openPopover === "copy" && (
                <div
                  data-batch-copy-popover="true"
                  className="qb-batch-popover absolute bottom-[44px] left-0 z-40 w-[248px] rounded-[11px] p-1.5 text-left"
                >
                  <button
                    type="button"
                    data-batch-copy-mode="context"
                    onClick={() => handleSelectCopyMode("context")}
                    className="qb-transition flex w-full cursor-pointer items-start justify-between gap-2 rounded-[8px] border-0 bg-transparent px-2.5 py-2 text-left hover:bg-[var(--bg-subtle)]"
                  >
                    <span className="flex flex-col items-start">
                      <span
                        className="text-[12px] font-medium"
                        style={{ color: "var(--text-primary)" }}
                      >
                        复制上下文（含选区与来源）
                      </span>
                      <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                        原话、来源、选区与批注分条排版，不含 AI 线索
                      </span>
                    </span>
                    {defaultCopyMode === "context" && (
                      <Check
                        size={13}
                        className="mt-0.5 shrink-0"
                        style={{ color: "var(--accent-beacon)" }}
                      />
                    )}
                  </button>
                  <button
                    type="button"
                    data-batch-copy-mode="raw"
                    onClick={() => handleSelectCopyMode("raw")}
                    className="qb-transition flex w-full cursor-pointer items-start justify-between gap-2 rounded-[8px] border-0 bg-transparent px-2.5 py-2 text-left hover:bg-[var(--bg-subtle)]"
                  >
                    <span className="flex flex-col items-start">
                      <span
                        className="text-[12px] font-medium"
                        style={{ color: "var(--text-primary)" }}
                      >
                        复制原话
                      </span>
                      <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                        按选取顺序分条复制用户输入
                      </span>
                    </span>
                    {defaultCopyMode === "raw" && (
                      <Check
                        size={13}
                        className="mt-0.5 shrink-0"
                        style={{ color: "var(--accent-beacon)" }}
                      />
                    )}
                  </button>
                </div>
              )}
            </div>

            {/* 批量移动（与复制同权同视觉语言，补齐向上展开箭头保持预期一致） */}
            <div className="relative">
              <button
                type="button"
                data-batch-move-trigger="true"
                aria-expanded={openPopover === "move"}
                data-active={openPopover === "move" ? "true" : undefined}
                disabled={busy}
                onClick={() => setOpenPopover((prev) => (prev === "move" ? null : "move"))}
                className="qb-batch-btn !h-[32px] !rounded-[9px] !px-2.5"
                title="批量移至其他抽屉或草稿"
              >
                <FolderInput size={13} style={{ color: "var(--text-muted)" }} />
                <span>移至</span>
                <ChevronUp
                  size={10.5}
                  style={{
                    color: "var(--text-muted)",
                    transform: openPopover === "move" ? "rotate(180deg)" : undefined,
                    transition: "transform 150ms var(--ease-snappy)",
                  }}
                />
              </button>

              {openPopover === "move" && (
                <div
                  data-batch-move-popover="true"
                  className="qb-batch-popover qb-scroll absolute bottom-[44px] left-0 z-40 max-h-[280px] w-[208px] overflow-y-auto rounded-[11px] p-1.5 text-left"
                >
                  <div
                    className="px-2.5 py-1 text-[10.5px] font-medium"
                    style={{ color: "var(--text-muted)" }}
                  >
                    将所选 {count} 条移至
                  </div>
                  <button
                    type="button"
                    data-batch-move-target="draft"
                    onClick={() => {
                      setOpenPopover(null);
                      void onBatchMoveToDraft();
                    }}
                    className="qb-transition flex w-full cursor-pointer items-center gap-2 rounded-[7px] border-0 bg-transparent px-2.5 py-1.5 text-[12px] hover:bg-[var(--bg-subtle)]"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <span
                      aria-hidden="true"
                      className="h-[6.5px] w-[6.5px] shrink-0 rounded-full"
                      style={{ backgroundColor: "var(--accent-beacon)" }}
                    />
                    <span className="truncate">草稿</span>
                  </button>
                  <button
                    type="button"
                    data-batch-move-target="unfiled"
                    onClick={() => {
                      setOpenPopover(null);
                      void onBatchMoveToGroup(null, "未分组");
                    }}
                    className="qb-transition flex w-full cursor-pointer items-center gap-2 rounded-[7px] border-0 bg-transparent px-2.5 py-1.5 text-[12px] hover:bg-[var(--bg-subtle)]"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <span
                      aria-hidden="true"
                      className="h-[6.5px] w-[6.5px] shrink-0 rounded-full"
                      style={{ backgroundColor: "var(--text-muted)" }}
                    />
                    <span className="truncate">未分组</span>
                  </button>
                  {drawerGroups.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      data-batch-move-target={String(g.id)}
                      onClick={() => {
                        setOpenPopover(null);
                        void onBatchMoveToGroup(g.id, g.name);
                      }}
                      className="qb-transition flex w-full cursor-pointer items-center gap-2 rounded-[7px] border-0 bg-transparent px-2.5 py-1.5 text-[12px] hover:bg-[var(--bg-subtle)]"
                      style={{ color: "var(--text-primary)" }}
                    >
                      <span
                        aria-hidden="true"
                        className="h-[6.5px] w-[6.5px] shrink-0 rounded-full"
                        style={{ backgroundColor: `var(--drawer-${g.palette}-ac)` }}
                      />
                      <span className="truncate">{g.name}</span>
                    </button>
                  ))}
                  <div
                    className="my-1 h-[1px]"
                    style={{ backgroundColor: "var(--border-hairline)" }}
                  />
                  <button
                    type="button"
                    data-batch-move-target="new-group"
                    onClick={() => {
                      setOpenPopover(null);
                      void onBatchCreateGroup();
                    }}
                    className="qb-transition flex w-full cursor-pointer items-center gap-2 rounded-[7px] border-0 bg-transparent px-2.5 py-1.5 text-[12px] font-medium hover:bg-[var(--status-ready-bg)]"
                    style={{ color: "var(--accent-beacon)" }}
                  >
                    <Plus size={12.5} />
                    <span>新建分组并移入</span>
                  </button>
                </div>
              )}
            </div>

            <span
              aria-hidden="true"
              className="mx-1 h-4 w-[1px] shrink-0"
              style={{ backgroundColor: "var(--border-hairline)" }}
            />

            {/* 批量标星 / 取消标星 */}
            <button
              type="button"
              data-batch-star-btn="true"
              disabled={busy}
              onClick={() => void onBatchToggleStar(!allStarred)}
              className="qb-batch-btn qb-batch-btn-icon !h-[32px] !w-[30px] !rounded-[9px]"
              aria-label={allStarred ? "取消所选星标" : "为所选记录标星"}
              title={allStarred ? "取消所选星标" : "为所选记录标星"}
            >
              <Star
                size={13.5}
                fill={allStarred ? "currentColor" : "none"}
                style={allStarred ? { color: "var(--accent-beacon)" } : undefined}
              />
            </button>

            {/* 批量扔进废纸篓 */}
            <button
              type="button"
              data-batch-trash-btn="true"
              disabled={busy}
              onClick={() => void onBatchTrash()}
              className="qb-batch-btn qb-batch-btn-icon !h-[32px] !w-[30px] !rounded-[9px]"
              data-tone="danger"
              aria-label="批量扔进废纸篓"
              title="扔进废纸篓（5 秒内可撤销）"
            >
              <Trash2 size={13.5} />
            </button>
          </>
        )}

        <span
          aria-hidden="true"
          className="mx-1 h-4 w-[1px] shrink-0"
          style={{ backgroundColor: "var(--border-hairline)" }}
        />

        <button
          type="button"
          data-batch-exit-btn="true"
          aria-label="清空已选并退出多选"
          title="清空已选并退出多选 (Esc)"
          onClick={onClearSelection}
          className="qb-batch-btn qb-batch-btn-icon !h-[32px] !w-[30px] !rounded-[9px]"
          style={{ color: "var(--text-muted)" }}
        >
          <X size={13.5} />
        </button>
      </div>
    </div>
  );
}
