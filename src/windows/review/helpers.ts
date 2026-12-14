import type {
  BeaconRecordItem,
  BeaconStatus,
  DrawerGroupItem,
  DrawerGroupPalette,
} from "../../shared/types";

export function formatContextTime(unixMs: number): string {
  const dt = new Date(unixMs);
  const now = new Date();
  const isToday = dt.toDateString() === now.toDateString();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday = dt.toDateString() === yesterday.toDateString();

  const hh = String(dt.getHours()).padStart(2, "0");
  const mm = String(dt.getMinutes()).padStart(2, "0");
  if (isToday) return `今天 ${hh}:${mm}`;
  if (isYesterday) return `昨天 ${hh}:${mm}`;
  return `${dt.getMonth() + 1}月${dt.getDate()}日 ${hh}:${mm}`;
}

export function formatShortTime(unixMs: number): string {
  const dt = new Date(unixMs);
  const now = new Date();
  const hh = String(dt.getHours()).padStart(2, "0");
  const mm = String(dt.getMinutes()).padStart(2, "0");
  if (dt.toDateString() === now.toDateString()) {
    return `${hh}:${mm}`;
  }
  return `${dt.getMonth() + 1}/${dt.getDate()} ${hh}:${mm}`;
}

/** 抽屉卡片底脚简短日期：当天显时分，当年省去精确分钟，跨年带年份 */
export function formatCompactDate(unixMs: number): string {
  const dt = new Date(unixMs);
  const now = new Date();
  if (dt.toDateString() === now.toDateString()) {
    const hh = String(dt.getHours()).padStart(2, "0");
    const mm = String(dt.getMinutes()).padStart(2, "0");
    return `${hh}:${mm}`;
  }
  if (dt.getFullYear() === now.getFullYear()) {
    return `${dt.getMonth() + 1}/${dt.getDate()}`;
  }
  return `${dt.getFullYear()}/${dt.getMonth() + 1}/${dt.getDate()}`;
}

/** 抽屉卡片批注轻回声：压缩换行与轻度 Markdown 语法标记，保留纯文字语义 */
export function formatNoteCardPreview(note: string | null | undefined): string {
  if (!note) return "";
  return note
    .replace(/```[\s\S]*?```/g, (block) => block.replace(/```[^\n]*\n?|```/g, " "))
    .replace(/^[ \t]*(?:#{1,6}\s+|[-*+]\s+(?:\[[ xX]\]\s+)?|\d+\.\s+|>\s+)/gm, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[*_~`]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function formatClockTime(unixMs: number): string {
  const dt = new Date(unixMs);
  const hh = String(dt.getHours()).padStart(2, "0");
  const mm = String(dt.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

export function getDateGroupKey(unixMs: number): string {
  const dt = new Date(unixMs);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function formatDateGroupLabel(unixMs: number): string {
  const dt = new Date(unixMs);
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const monthDay = `${dt.getMonth() + 1}月${dt.getDate()}日`;

  if (dt.toDateString() === now.toDateString()) return "今天";
  if (dt.toDateString() === yesterday.toDateString()) return "昨天";
  if (dt.getFullYear() === now.getFullYear()) return monthDay;
  return `${dt.getFullYear()}年${monthDay}`;
}

const SYMBOL_FLAG_LABELS: Record<string, string> = {
  "?": "存疑标记 · ?",
  "？": "存疑标记 · ?",
  "!": "反直觉标记 · !",
  "！": "反直觉标记 · !",
  "~": "联想标记 · ~",
  "～": "联想标记 · ~",
};

export function isSingleSymbolFlag(rawInput: string): boolean {
  return rawInput.trim() in SYMBOL_FLAG_LABELS;
}

/** 零字插旗或单符号直觉标记的轻标识，用于详情页告知捕获方式 */
export function getFlagBadgeLabel(
  rawInput: string,
  contextText?: string | null,
  hasImage = false,
): string | null {
  const raw = rawInput.trim();
  if (!raw) {
    if (contextText?.trim() && hasImage) return "划词+截图插旗";
    if (contextText?.trim()) return "划词插旗";
    return hasImage ? "截图插旗" : null;
  }
  return SYMBOL_FLAG_LABELS[raw] ?? null;
}

/** 列表与详情的主标题：常规输入始终以用户原文为最高视觉重心；零字/单符号插旗回退至提炼切入点或选区预览 */
export function getPrimaryQuestionTitle(
  rawInput: string,
  restoredQuestion?: string | null,
  contextText?: string | null,
  hasImage = false,
): string {
  const raw = rawInput.trim();
  if (raw && !isSingleSymbolFlag(raw)) return raw;
  const restored = restoredQuestion?.trim();
  if (restored) return restored;
  const ctx = contextText?.trim();
  if (ctx) return ctx.length > 60 ? `${ctx.slice(0, 60)}…` : ctx;
  if (hasImage) return "（附带现场截图）";
  return raw || "（空记录）";
}

/** 当 AI 提炼后的切入点与用户原文不同（且非零字/单符号插旗）时，作为次级“AI 理解”副标题展示 */
export function getAiSubQuestion(
  rawInput: string,
  restoredQuestion?: string | null,
): string | null {
  const raw = rawInput.trim();
  const restored = restoredQuestion?.trim();
  if (!raw || isSingleSymbolFlag(raw) || !restored || raw === restored) return null;
  return restored;
}

export function formatSourceName(sourceTitle: string, sourceApp: string): string {
  const title = sourceTitle.trim();
  const app = sourceApp.trim();
  return title || app || "纯独立念头";
}

/** 左侧记录列表的精简来源名：纯独立念头返回 null 保持留白，外部来源先剥离浏览器后缀 */
export function formatListSourceName(sourceTitle: string, sourceApp: string): string | null {
  const attr = formatSourceAttribution(sourceTitle, sourceApp);
  if (attr.isPureThought) return null;
  return attr.primary;
}

export interface SourceAttribution {
  primary: string;
  secondary: string | null;
  full: string;
  isPureThought: boolean;
}

const TRAILING_BROWSER_SUFFIX_RE =
  /\s+[-–—]\s+(?:Google Chrome|Microsoft\u200b?\s*Edge|Mozilla Firefox|Brave|Arc|Opera|Vivaldi|Safari|360安全浏览器|QQ浏览器)(?:\s*\([^)]*\))?$/i;

/**
 * 视觉提纯来源标题：剥离尾部常见浏览器壳名称，并将剩余末段站名/应用拆作次级后缀。
 * 原始全名保留在 full 中供 title 提示使用。
 */
export function formatSourceAttribution(
  sourceTitle: string,
  sourceApp: string,
): SourceAttribution {
  const rawTitle = sourceTitle.trim();
  const rawApp = sourceApp.trim();
  const full = rawTitle || rawApp || "纯独立念头";
  if (!rawTitle && !rawApp) {
    return { primary: "纯独立念头", secondary: null, full, isPureThought: true };
  }
  if (!rawTitle) {
    return { primary: rawApp, secondary: null, full, isPureThought: false };
  }

  const cleaned = rawTitle.replace(TRAILING_BROWSER_SUFFIX_RE, "").trim() || rawTitle;
  const parts = cleaned
    .split(/\s+[-–—]\s+/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length >= 2) {
    const secondary = parts[parts.length - 1];
    const primary = parts.slice(0, -1).join(" - ");
    return { primary, secondary, full, isPureThought: false };
  }

  return { primary: cleaned, secondary: null, full, isPureThought: false };
}

export interface StatusMeta {
  label: string;
  dot: string;
  color: string;
  bg: string;
  border: string;
  hollowDot?: boolean;
  hint: string;
}

export const STATUS_META: Record<BeaconStatus, StatusMeta> = {
  queued: {
    label: "等待整理",
    dot: "var(--status-ready-dot)",
    color: "var(--status-ready-fg)",
    bg: "var(--status-ready-bg)",
    border: "var(--status-ready-border)",
    hint: "已记下，正在排队等待后台整理",
  },
  processing: {
    label: "整理中",
    dot: "var(--status-ready-dot)",
    color: "var(--status-ready-fg)",
    bg: "var(--status-ready-bg)",
    border: "var(--status-ready-border)",
    hint: "后台正在帮你梳理切入点和参考线索",
  },
  ready: {
    label: "草稿",
    dot: "var(--status-ready-dot)",
    color: "var(--status-ready-fg)",
    bg: "var(--status-ready-bg)",
    border: "var(--status-ready-border)",
    hint: "正在桌上草稿中；随时可继续编辑或收进抽屉，连续 14 天未编辑自动滑进抽屉",
  },
  expired: {
    label: "已收进抽屉",
    dot: "var(--status-archived-dot)",
    color: "var(--status-archived-fg)",
    bg: "var(--status-archived-bg)",
    border: "var(--status-archived-border)",
    hollowDot: true,
    hint: "超过 14 天未翻动，已静默滑进抽屉；随时可移回草稿",
  },
  failed: {
    label: "整理失败",
    dot: "var(--status-failed-dot)",
    color: "var(--status-failed-fg)",
    bg: "var(--status-failed-bg)",
    border: "var(--status-failed-border)",
    hint: "请求失败，检查 AI 模型配置后可一键重试",
  },
  exported: {
    label: "已导出",
    dot: "var(--status-exported-dot)",
    color: "var(--status-exported-fg)",
    bg: "var(--status-exported-bg)",
    border: "var(--status-exported-border)",
    hint: "已导出到本地 Markdown 笔记并收进抽屉",
  },
  archived: {
    label: "已收进抽屉",
    dot: "var(--status-archived-dot)",
    color: "var(--status-archived-fg)",
    bg: "var(--status-archived-bg)",
    border: "var(--status-archived-border)",
    hollowDot: true,
    hint: "已收进抽屉，随时可移回草稿",
  },
  escalated: {
    label: "已问 AI",
    dot: "var(--status-escalated-dot)",
    color: "var(--status-escalated-fg)",
    bg: "var(--status-escalated-bg)",
    border: "var(--status-escalated-border)",
    hint: "已携带上下文直接转去问 AI",
  },
  trashed: {
    label: "废纸篓",
    dot: "var(--status-failed-dot)",
    color: "var(--status-failed-fg)",
    bg: "var(--status-failed-bg)",
    border: "var(--status-failed-border)",
    hollowDot: true,
    hint: "已在废纸篓中，30 天内随时可恢复到草稿",
  },
};

export function getTrashRemainingDays(trashedAt?: number | null): number {
  const base = trashedAt ?? Date.now();
  const elapsedMs = Math.max(0, Date.now() - base);
  const remainingMs = Math.max(0, 30 * 24 * 60 * 60 * 1000 - elapsedMs);
  return Math.max(1, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)));
}

export function isLocalLlmUrl(baseUrl: string): boolean {
  const lower = baseUrl.trim().toLowerCase();
  return (
    lower.startsWith("http://localhost") ||
    lower.startsWith("http://127.0.0.1") ||
    lower.startsWith("http://[::1]")
  );
}

export const LLM_ACCESS_ROUTES = {
  deepseek: { name: "DeepSeek 官方 API", baseUrl: "https://api.deepseek.com/v1" },
  openai: { name: "OpenAI 官方 API", baseUrl: "https://api.openai.com/v1" },
  siliconflow: { name: "硅基流动", baseUrl: "https://api.siliconflow.cn/v1" },
  openrouter: { name: "OpenRouter", baseUrl: "https://openrouter.ai/api/v1" },
  ollama: { name: "本地 Ollama", baseUrl: "http://127.0.0.1:11434/v1" },
} as const;

export interface LlmModelAccess {
  route: keyof typeof LLM_ACCESS_ROUTES;
  modelId: string;
}

interface LlmModelPreset {
  id: string;
  name: string;
  access: readonly [LlmModelAccess, ...LlmModelAccess[]];
}

interface LlmCompanyPreset {
  id: string;
  name: string;
  models: readonly LlmModelPreset[];
}

export const LLM_COMPANY_PRESETS: readonly LlmCompanyPreset[] = [
  {
    id: "openai",
    name: "OpenAI",
    models: [
      { id: "gpt-5.4-mini", name: "GPT-5.4 mini", access: [{ route: "openai", modelId: "gpt-5.4-mini" }] },
      { id: "gpt-5.6-luna", name: "GPT-5.6 Luna", access: [{ route: "openai", modelId: "gpt-5.6-luna" }] },
      { id: "gpt-5.6-terra", name: "GPT-5.6 Terra", access: [{ route: "openai", modelId: "gpt-5.6-terra" }] },
    ],
  },
  {
    id: "anthropic",
    name: "Anthropic",
    models: [
      { id: "claude-sonnet-4.6", name: "Claude Sonnet 4.6", access: [{ route: "openrouter", modelId: "anthropic/claude-sonnet-4.6" }] },
    ],
  },
  {
    id: "google",
    name: "Google",
    models: [
      { id: "gemini-3.5-flash", name: "Gemini 3.5 Flash", access: [{ route: "openrouter", modelId: "google/gemini-3.5-flash" }] },
      { id: "gemma4-e4b", name: "Gemma 4 E4B", access: [{ route: "ollama", modelId: "gemma4:e4b" }] },
    ],
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    models: [
      {
        id: "deepseek-flash",
        name: "DeepSeek V4.1 Flash",
        access: [
          { route: "deepseek", modelId: "deepseek-flash" },
          { route: "siliconflow", modelId: "deepseek-ai/DeepSeek-V4.1-Flash" },
        ],
      },
      { id: "deepseek-v4-pro", name: "DeepSeek V4 Pro", access: [{ route: "deepseek", modelId: "deepseek-v4-pro" }] },
    ],
  },
  {
    id: "alibaba",
    name: "阿里巴巴",
    models: [
      { id: "qwen3.8-27b", name: "通义千问 3.8 27B", access: [{ route: "siliconflow", modelId: "Qwen/Qwen3.8-27B" }] },
      { id: "qwen3.7-plus", name: "通义千问 3.7 Plus", access: [{ route: "openrouter", modelId: "qwen/qwen3.7-plus" }] },
      { id: "qwen3.5-4b", name: "通义千问 3.5 4B", access: [{ route: "ollama", modelId: "qwen3.5:4b" }] },
      { id: "qwen3.5-9b", name: "通义千问 3.5 9B", access: [{ route: "ollama", modelId: "qwen3.5:9b" }] },
      { id: "qwen2.5-7b", name: "通义千问 2.5 7B", access: [{ route: "ollama", modelId: "qwen2.5:7b" }] },
    ],
  },
  {
    id: "zhipu",
    name: "智谱",
    models: [
      { id: "glm-5.3-flash", name: "GLM-5.3 Flash", access: [{ route: "siliconflow", modelId: "zai-org/GLM-5.3-Flash" }] },
    ],
  },
  {
    id: "moonshot",
    name: "月之暗面",
    models: [
      {
        id: "kimi-k2.6",
        name: "Kimi K2.6",
        access: [
          { route: "siliconflow", modelId: "Pro/moonshotai/Kimi-K2.6" },
          { route: "openrouter", modelId: "moonshotai/kimi-k2.6" },
        ],
      },
    ],
  },
  {
    id: "minimax",
    name: "MiniMax",
    models: [
      { id: "minimax-m2.7", name: "MiniMax M2.7", access: [{ route: "openrouter", modelId: "minimax/minimax-m2.7" }] },
    ],
  },
];

export function findLlmPreset(baseUrl: string, modelId: string) {
  const normalizedUrl = baseUrl.trim().replace(/\/+$/, "");
  const normalizedModel = modelId.trim();
  for (const company of LLM_COMPANY_PRESETS) {
    for (const model of company.models) {
      const access = model.access.find((entry) =>
        LLM_ACCESS_ROUTES[entry.route].baseUrl === normalizedUrl && entry.modelId === normalizedModel,
      );
      if (access) return { company, model, access };
    }
  }
  return null;
}

export interface EscapePreset {
  id: string;
  name: string;
  url: string;
  supportsDirectPrompt: boolean;
}

export const ESCAPE_TARGET_PRESETS: EscapePreset[] = [
  {
    id: "chatgpt",
    name: "ChatGPT",
    url: "https://chatgpt.com/?q={encoded_prompt}",
    supportsDirectPrompt: true,
  },
  {
    id: "perplexity",
    name: "Perplexity",
    url: "https://www.perplexity.ai/search?q={encoded_prompt}",
    supportsDirectPrompt: true,
  },
  {
    id: "deepseek",
    name: "DeepSeek 网页版",
    url: "https://chat.deepseek.com/",
    supportsDirectPrompt: false,
  },
  {
    id: "claude",
    name: "Claude",
    url: "https://claude.ai/new",
    supportsDirectPrompt: false,
  },
  {
    id: "kimi",
    name: "Kimi",
    url: "https://kimi.moonshot.cn/",
    supportsDirectPrompt: false,
  },
];

export function getEscapeTargetName(escapeTargetUrl?: string | null): string {
  if (!escapeTargetUrl) return "AI";
  const matched = ESCAPE_TARGET_PRESETS.find((p) => p.url === escapeTargetUrl.trim());
  return matched ? matched.name : "AI";
}

type RecordMarkdownCopySource = Pick<
  BeaconRecordItem,
  | "rawInput"
  | "userNote"
  | "contextText"
  | "imagePath"
  | "sourceApp"
  | "sourceTitle"
  | "sourceAnchor"
  | "createdAt"
>;

export function formatRecordForMarkdownCopy(rec: RecordMarkdownCopySource): string {
  const hasImage = Boolean(rec.imagePath);
  const title = getPrimaryQuestionTitle(rec.rawInput, null, rec.contextText, hasImage);
  const flagBadge = getFlagBadgeLabel(rec.rawInput, rec.contextText, hasImage);
  const lines: string[] = [`# ${title}`, "", "## 我的想法与现场", ""];

  if (flagBadge) {
    lines.push(`- 记录方式：${flagBadge}`);
  } else if (rec.rawInput.trim()) {
    lines.push(`- 原始想法：${rec.rawInput.trim()}`);
  }
  lines.push(
    `- 来源现场：${formatSourceName(rec.sourceTitle, rec.sourceApp)}（${formatContextTime(rec.createdAt)}）`,
  );
  if (rec.sourceAnchor) {
    lines.push(`- 原文链接：${rec.sourceAnchor}`);
  }
  if (rec.contextText?.trim()) {
    lines.push("", `> ${rec.contextText.trim().replace(/\n/g, "\n> ")}`);
  }

  const trimmedNote = rec.userNote?.trim();
  lines.push("", "## 我的判断与补记", "", trimmedNote ? trimmedNote : "- ");

  return lines.join("\n").trim();
}

export interface TagStat {
  tag: string;
  count: number;
}

export interface TagSaveUndoInfo {
  removedTag: string;
  previousTags: string[];
}

export const MAX_USER_TOPIC_TAGS = 8;
const MAX_TOPIC_TAG_CHARS = 20;

export function normalizeTagInput(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/^[#＃]+/, "")
    .replace(/[,，;；]+$/, "")
    .trim();
  if (!cleaned || Array.from(cleaned).length > MAX_TOPIC_TAG_CHARS) {
    return "";
  }
  return cleaned;
}

export function isDraftStatus(status: BeaconStatus): boolean {
  return (
    status === "queued" ||
    status === "processing" ||
    status === "ready" ||
    status === "failed"
  );
}

/** 位于「草稿」组（未编组）且尚未被用户点开浏览的新捕获记录 */
export function isUnreadDraftRecord(
  rec: Pick<BeaconRecordItem, "status" | "drawerGroupId" | "reviewedAt">,
): boolean {
  return rec.drawerGroupId === null && rec.reviewedAt === null && isDraftStatus(rec.status);
}

export interface SearchableRecordLike {
  rawInput: string;
  userNote?: string | null;
  contextText?: string | null;
  restoredQuestion?: string | null;
  hookSentence?: string | null;
  imagePath?: string | null;
  sourceTitle: string;
  sourceApp: string;
  topicTags: readonly string[];
}

export interface SearchHighlightSegment {
  text: string;
  highlighted: boolean;
}

export interface CrossSpaceSearchTransfer {
  query: string;
  tags: string[];
  recordId?: number;
}

export const DRAWER_PALETTE_ORDER: readonly DrawerGroupPalette[] = [
  "amber",
  "slate",
  "sage",
  "ivory",
  "rose",
];

export function getNextDrawerPalette(
  groups: readonly Pick<DrawerGroupItem, "palette">[],
): DrawerGroupPalette {
  return DRAWER_PALETTE_ORDER[groups.length % DRAWER_PALETTE_ORDER.length];
}

export function tokenizeSearchQuery(query: string): string[] {
  const seen = new Set<string>();
  const tokens: string[] = [];
  for (const part of query.trim().split(/\s+/)) {
    const cleaned = part.trim();
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    tokens.push(cleaned);
  }
  return tokens;
}

function isAsciiLetter(ch: string | undefined): boolean {
  if (!ch) return false;
  const code = ch.charCodeAt(0);
  return (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
}

function isAsciiLower(ch: string | undefined): boolean {
  if (!ch) return false;
  const code = ch.charCodeAt(0);
  return code >= 97 && code <= 122;
}

function isAsciiUpper(ch: string | undefined): boolean {
  if (!ch) return false;
  const code = ch.charCodeAt(0);
  return code >= 65 && code <= 90;
}

function isAsciiAlnum(ch: string | undefined): boolean {
  if (!ch) return false;
  const code = ch.charCodeAt(0);
  return (
    (code >= 48 && code <= 57) ||
    (code >= 65 && code <= 90) ||
    (code >= 97 && code <= 122)
  );
}

const PURE_ASCII_LETTERS_RE = /^[a-z]+$/i;
const PURE_ASCII_ALNUM_RE = /^[a-z0-9]+$/i;

/**
 * 词边界感知的搜索词定位（匹配、截窗、高亮三处共用同一原语）：
 * - 1~2 位纯 ASCII 字母/数字短词（如 AI / UI / v2）：要求左右词边界或驼峰边界（允许 OpenAI / 重型AI系统 / AI2026，过滤 detail / main / email）
 * - ≥3 位纯 ASCII 字母/数字词（如 query / beacon / mcp）：要求左侧词边界或驼峰边界，允许前缀匹配
 * - 中文及含非 ASCII 符号的词：任意位置大小写不敏感子串匹配
 */
function findTokenRangesInText(
  text: string,
  token: string,
): Array<[number, number]> {
  if (!text || !token) return [];
  const lowerText = text.toLowerCase();
  const lowerToken = token.toLowerCase();
  const len = lowerToken.length;
  const isAlnumToken = PURE_ASCII_ALNUM_RE.test(token);
  const isLettersOnly = PURE_ASCII_LETTERS_RE.test(token);
  const needLeftBoundary = isAlnumToken;
  const needRightBoundary = isAlnumToken && len <= 2;

  const ranges: Array<[number, number]> = [];
  let cursor = 0;
  while (cursor <= lowerText.length - len) {
    const idx = lowerText.indexOf(lowerToken, cursor);
    if (idx === -1) break;
    const end = idx + len;
    const prev = idx > 0 ? text[idx - 1] : undefined;
    const next = end < text.length ? text[end] : undefined;

    let leftOk = true;
    if (needLeftBoundary) {
      const prevBlocks = isLettersOnly ? isAsciiLetter(prev) : isAsciiAlnum(prev);
      const camelLeft = isAsciiLower(prev) && isAsciiUpper(text[idx]);
      leftOk = !prevBlocks || camelLeft;
    }

    let rightOk = true;
    if (needRightBoundary) {
      const nextBlocks = isLettersOnly ? isAsciiLetter(next) : isAsciiAlnum(next);
      const camelRight = isAsciiLower(text[end - 1]) && isAsciiUpper(next);
      rightOk = !nextBlocks || camelRight;
    }

    if (leftOk && rightOk) {
      ranges.push([idx, end]);
    }
    cursor = idx + 1;
  }
  return ranges;
}

export function hasSearchTokenMatch(text: string | null | undefined, token: string): boolean {
  if (!text || !token) return false;
  return findTokenRangesInText(text, token).length > 0;
}

export function hasAnySearchTokenMatch(
  text: string | null | undefined,
  tokens: readonly string[],
): boolean {
  if (!text || tokens.length === 0) return false;
  return tokens.some((token) => findTokenRangesInText(text, token).length > 0);
}

/** 将文本切分为普通/高亮片段，重叠命中自动合并 */
export function splitTextBySearchTokens(
  text: string,
  tokens: readonly string[],
): SearchHighlightSegment[] {
  if (!text || tokens.length === 0) {
    return text ? [{ text, highlighted: false }] : [];
  }
  const rawRanges: Array<[number, number]> = [];
  for (const token of tokens) {
    for (const range of findTokenRangesInText(text, token)) {
      rawRanges.push(range);
    }
  }
  if (rawRanges.length === 0) {
    return [{ text, highlighted: false }];
  }
  rawRanges.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  const merged: Array<[number, number]> = [];
  for (const [start, end] of rawRanges) {
    const last = merged[merged.length - 1];
    if (last && start <= last[1]) {
      if (end > last[1]) last[1] = end;
    } else {
      merged.push([start, end]);
    }
  }
  const segments: SearchHighlightSegment[] = [];
  let pos = 0;
  for (const [start, end] of merged) {
    if (start > pos) {
      segments.push({ text: text.slice(pos, start), highlighted: false });
    }
    segments.push({ text: text.slice(start, end), highlighted: true });
    pos = end;
  }
  if (pos < text.length) {
    segments.push({ text: text.slice(pos), highlighted: false });
  }
  return segments;
}

/**
 * 在长文本（选区上下文或个人批注）中定位最早命中词并截取窗口：
 * - 若命中本来就在第一行内（前 18 字内），保持从头展示不强加省略号
 * - 若命中较靠后，以命中词为中心向前留 14 字、向后留 88 字截窗，确保 2 行截断内稳稳看见高亮
 */
export function findTextSnippet(
  rawText: string | null | undefined,
  tokens: readonly string[],
): string | null {
  const cleaned = rawText?.replace(/\s+/g, " ").trim();
  if (!cleaned || tokens.length === 0) return null;
  let earliest = -1;
  for (const token of tokens) {
    const ranges = findTokenRangesInText(cleaned, token);
    if (ranges.length > 0 && (earliest === -1 || ranges[0][0] < earliest)) {
      earliest = ranges[0][0];
    }
  }
  if (earliest === -1) return null;
  if (earliest <= 18) return cleaned;
  const start = Math.max(0, earliest - 14);
  const end = Math.min(cleaned.length, earliest + 88);
  return `${start > 0 ? "…" : ""}${cleaned.slice(start, end)}${end < cleaned.length ? "…" : ""}`;
}

interface SearchRecordFields {
  primaryTitle: string;
  contextText: string;
  notePreview: string;
  tagsText: string;
  sourceText: string;
  combined: string;
}

function extractSearchRecordFields(rec: SearchableRecordLike): SearchRecordFields {
  const primaryTitle = getPrimaryQuestionTitle(
    rec.rawInput,
    rec.restoredQuestion,
    rec.contextText,
    Boolean(rec.imagePath),
  );
  const contextText = rec.contextText?.replace(/\s+/g, " ").trim() ?? "";
  const notePreview = formatNoteCardPreview(rec.userNote);
  const tagsText = rec.topicTags.join(" ");
  const sourceFull = formatSourceAttribution(rec.sourceTitle, rec.sourceApp).full;
  const sourceText = [sourceFull, rec.sourceTitle, rec.sourceApp].filter(Boolean).join(" ");
  // 仅检索卡片可见/可解释字段，避免隐藏的 AI 衍生文案造成无法归因的幽灵命中
  const combined = [primaryTitle, contextText, notePreview, tagsText, sourceText].join("\n");
  return {
    primaryTitle,
    contextText,
    notePreview,
    tagsText,
    sourceText,
    combined,
  };
}

/** 计算单条记录在搜索条件下的相关性分档（null 表示不命中；数字越小相关性越强） */
export function scoreSearchMatch(
  rec: SearchableRecordLike,
  query: string,
  selectedTags: readonly string[],
): number | null {
  const requiredTags = selectedTags.map((t) => t.trim().toLowerCase()).filter(Boolean);
  if (requiredTags.length > 0) {
    const recordTagsLower = new Set(rec.topicTags.map((t) => t.trim().toLowerCase()));
    if (!requiredTags.every((t) => recordTagsLower.has(t))) return null;
  }
  const tokens = tokenizeSearchQuery(query);
  if (tokens.length === 0) return 3;

  const fields = extractSearchRecordFields(rec);
  if (!tokens.every((token) => hasSearchTokenMatch(fields.combined, token))) {
    return null;
  }

  let titleHits = 0;
  let bodyHits = 0;
  let tagHits = 0;
  for (const token of tokens) {
    if (hasSearchTokenMatch(fields.primaryTitle, token)) {
      titleHits += 1;
    }
    if (
      hasSearchTokenMatch(fields.notePreview, token) ||
      hasSearchTokenMatch(fields.contextText, token)
    ) {
      bodyHits += 1;
    }
    if (hasSearchTokenMatch(fields.tagsText, token)) {
      tagHits += 1;
    }
  }

  if (titleHits === tokens.length) return 0;
  if (titleHits > 0) return 1;
  if (bodyHits > 0) return 2;
  if (tagHits > 0) return 3;
  return 4;
}

export function matchesSearchFilter(
  rec: SearchableRecordLike,
  query: string,
  selectedTags: readonly string[],
): boolean {
  return scoreSearchMatch(rec, query, selectedTags) !== null;
}

/** 过滤并按相关性静默分层排序（同档保持原有时间倒序） */
export function filterAndRankSearchRecords<T extends SearchableRecordLike>(
  records: readonly T[],
  query: string,
  selectedTags: readonly string[],
): T[] {
  const ranked: Array<{ rec: T; rank: number; index: number }> = [];
  for (let i = 0; i < records.length; i += 1) {
    const rec = records[i];
    const rank = scoreSearchMatch(rec, query, selectedTags);
    if (rank !== null) {
      ranked.push({ rec, rank, index: i });
    }
  }
  ranked.sort((a, b) => a.rank - b.rank || a.index - b.index);
  return ranked.map((item) => item.rec);
}

/** 抽屉卡片悬停一键复制：原文 + 选区（不含整篇 Markdown 模板，适合随手粘贴复用） */
export function formatCardQuickCopy(rec: Pick<BeaconRecordItem, "rawInput" | "restoredQuestion" | "contextText" | "imagePath">): string {
  const primary = getPrimaryQuestionTitle(
    rec.rawInput,
    rec.restoredQuestion,
    rec.contextText,
    Boolean(rec.imagePath),
  );
  const ctx = rec.contextText?.trim();
  if (ctx && ctx !== primary) {
    return `${primary}\n\n> ${ctx.replace(/\n/g, "\n> ")}`;
  }
  return primary;
}

export function computeTagStats(
  records: readonly { topicTags: readonly string[] }[],
): TagStat[] {
  const map = new Map<string, TagStat>();
  for (const rec of records) {
    const seenInRecord = new Set<string>();
    for (const raw of rec.topicTags) {
      const cleaned = normalizeTagInput(raw);
      if (!cleaned) continue;
      const key = cleaned.toLowerCase();
      if (seenInRecord.has(key)) continue;
      seenInRecord.add(key);
      const prev = map.get(key);
      if (prev) {
        prev.count += 1;
      } else {
        map.set(key, { tag: cleaned, count: 1 });
      }
    }
  }
  return Array.from(map.values()).sort(
    (a, b) => b.count - a.count || a.tag.localeCompare(b.tag, "zh-CN"),
  );
}
