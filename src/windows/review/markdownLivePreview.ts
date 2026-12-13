import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { markdown } from "@codemirror/lang-markdown";
import { syntaxTree } from "@codemirror/language";
import { type Extension, type Range } from "@codemirror/state";
import {
  Decoration,
  type DecorationSet,
  EditorView,
  keymap,
  placeholder as cmPlaceholder,
  ViewPlugin,
  type ViewUpdate,
  WidgetType,
} from "@codemirror/view";
import { GFM } from "@lezer/markdown";

const HEADING_LEVELS: Record<string, number> = {
  ATXHeading1: 1,
  ATXHeading2: 2,
  ATXHeading3: 3,
  ATXHeading4: 4,
  ATXHeading5: 5,
  ATXHeading6: 6,
};

const SAFE_URL_RE = /^https?:\/\//i;

class BulletWidget extends WidgetType {
  toDOM() {
    const span = document.createElement("span");
    span.className = "qb-cm-bullet";
    span.textContent = "•";
    span.setAttribute("aria-hidden", "true");
    return span;
  }

  ignoreEvent() {
    return false;
  }
}

class TaskCheckboxWidget extends WidgetType {
  constructor(
    private readonly checked: boolean,
    private readonly markerFrom: number,
    private readonly markerTo: number,
  ) {
    super();
  }

  eq(other: TaskCheckboxWidget) {
    return (
      other.checked === this.checked &&
      other.markerFrom === this.markerFrom &&
      other.markerTo === this.markerTo
    );
  }

  toDOM(view: EditorView) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `qb-cm-task${this.checked ? " is-checked" : ""}`;
    btn.setAttribute("role", "checkbox");
    btn.setAttribute("aria-checked", this.checked ? "true" : "false");
    btn.setAttribute("aria-label", this.checked ? "取消完成任务" : "标记完成任务");
    btn.textContent = this.checked ? "☑" : "□";
    btn.addEventListener("mousedown", (event) => {
      event.preventDefault();
    });
    btn.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      view.dispatch({
        changes: {
          from: this.markerFrom,
          to: this.markerTo,
          insert: this.checked ? "[ ]" : "[x]",
        },
      });
    });
    return btn;
  }

  ignoreEvent() {
    return true;
  }
}

class HorizontalRuleWidget extends WidgetType {
  toDOM() {
    const hr = document.createElement("span");
    hr.className = "qb-cm-hr";
    hr.setAttribute("aria-hidden", "true");
    return hr;
  }

  ignoreEvent() {
    return false;
  }
}

class LinkOpenWidget extends WidgetType {
  constructor(
    private readonly url: string,
    private readonly onOpenLink: (url: string) => void,
  ) {
    super();
  }

  eq(other: LinkOpenWidget) {
    return other.url === this.url;
  }

  toDOM() {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "qb-cm-link-open";
    btn.title = `打开链接：${this.url}`;
    btn.setAttribute("aria-label", `打开链接 ${this.url}`);
    btn.textContent = "↗";
    btn.addEventListener("mousedown", (event) => {
      event.preventDefault();
    });
    btn.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      this.onOpenLink(this.url);
    });
    return btn;
  }

  ignoreEvent() {
    return true;
  }
}

const hiddenDeco = Decoration.replace({});
const syntaxDeco = Decoration.mark({ class: "qb-cm-syntax" });
const strongDeco = Decoration.mark({ class: "qb-cm-strong" });
const emDeco = Decoration.mark({ class: "qb-cm-em" });
const delDeco = Decoration.mark({ class: "qb-cm-del" });
const inlineCodeDeco = Decoration.mark({ class: "qb-cm-inline-code" });
const listMarkerDeco = Decoration.mark({ class: "qb-cm-list-marker" });
const taskDoneDeco = Decoration.mark({ class: "qb-cm-task-done" });
const quoteLineDeco = Decoration.line({ class: "qb-cm-quote" });
const codeBlockLineDeco = Decoration.line({ class: "qb-cm-codeblock" });
const codeBlockStartDeco = Decoration.line({ class: "qb-cm-codeblock qb-cm-codeblock-start" });
const codeBlockEndDeco = Decoration.line({ class: "qb-cm-codeblock qb-cm-codeblock-end" });
const codeBlockSingleDeco = Decoration.line({
  class: "qb-cm-codeblock qb-cm-codeblock-start qb-cm-codeblock-end",
});
const fenceLineDeco = Decoration.line({ class: "qb-cm-fence-line" });
const bulletReplaceDeco = Decoration.replace({ widget: new BulletWidget() });
const hrReplaceDeco = Decoration.replace({ widget: new HorizontalRuleWidget() });

const headingLineDecos: Record<number, Decoration> = {
  1: Decoration.line({ class: "qb-cm-h qb-cm-h1" }),
  2: Decoration.line({ class: "qb-cm-h qb-cm-h2" }),
  3: Decoration.line({ class: "qb-cm-h qb-cm-h3" }),
  4: Decoration.line({ class: "qb-cm-h qb-cm-h4" }),
  5: Decoration.line({ class: "qb-cm-h qb-cm-h5" }),
  6: Decoration.line({ class: "qb-cm-h qb-cm-h6" }),
};

function isActiveRange(view: EditorView, from: number, to: number): boolean {
  if (!view.hasFocus) return false;
  for (const range of view.state.selection.ranges) {
    if (range.from <= to && range.to >= from) return true;
  }
  return false;
}

function buildLivePreviewDecorations(
  view: EditorView,
  onOpenLinkRef: { current: (url: string) => void },
): DecorationSet {
  const { state } = view;
  const { doc } = state;
  const decos: Range<Decoration>[] = [];
  const tree = syntaxTree(state);

  const push = (from: number, to: number, deco: Decoration) => {
    if (from < 0 || to > doc.length || from > to) return;
    decos.push(deco.range(from, to));
  };

  // ViewPlugin 的 replace 装饰禁止跨行；若跨行则安全降级为浅灰标记。
  const pushHideOrSyntax = (from: number, to: number, active: boolean) => {
    if (from < 0 || to > doc.length || from >= to) return;
    if (active || doc.lineAt(from).number !== doc.lineAt(to).number) {
      decos.push(syntaxDeco.range(from, to));
    } else {
      decos.push(hiddenDeco.range(from, to));
    }
  };

  for (const { from: vpFrom, to: vpTo } of view.visibleRanges) {
    tree.iterate({
      from: vpFrom,
      to: vpTo,
      enter(nodeRef) {
        const { name, from, to } = nodeRef;

        // 1. ATX 标题 (# ~ ######)
        const headingLevel = HEADING_LEVELS[name];
        if (headingLevel) {
          const line = doc.lineAt(from);
          const active = isActiveRange(view, line.from, line.to);
          push(line.from, line.from, headingLineDecos[headingLevel]);

          let cursor = nodeRef.node.firstChild;
          let handledLeading = false;
          while (cursor) {
            if (cursor.name === "HeaderMark") {
              if (!handledLeading && cursor.from <= line.from + 3) {
                handledLeading = true;
                const afterSpace =
                  cursor.to < line.to &&
                  (doc.sliceString(cursor.to, cursor.to + 1) === " " ||
                    doc.sliceString(cursor.to, cursor.to + 1) === "\t")
                    ? cursor.to + 1
                    : cursor.to;
                const hasHeadingText = line.to > afterSpace;
                if (active || !hasHeadingText) {
                  push(cursor.from, afterSpace, syntaxDeco);
                } else {
                  push(cursor.from, afterSpace, hiddenDeco);
                }
              } else {
                // 行尾闭合 # 符号
                const beforeSpace =
                  cursor.from > line.from && doc.sliceString(cursor.from - 1, cursor.from) === " "
                    ? cursor.from - 1
                    : cursor.from;
                if (active) {
                  push(beforeSpace, cursor.to, syntaxDeco);
                } else {
                  push(beforeSpace, cursor.to, hiddenDeco);
                }
              }
            }
            cursor = cursor.nextSibling;
          }
          return;
        }

        // 2. 引用块 (> ...)
        if (name === "Blockquote") {
          const startLine = doc.lineAt(from).number;
          const endLine = doc.lineAt(Math.max(from, to - 1)).number;
          for (let n = startLine; n <= endLine; n++) {
            const line = doc.line(n);
            push(line.from, line.from, quoteLineDeco);
          }
          return;
        }

        if (name === "QuoteMark") {
          const line = doc.lineAt(from);
          const active = isActiveRange(view, line.from, line.to);
          const markEnd =
            to < line.to && doc.sliceString(to, to + 1) === " " ? to + 1 : to;
          const hasText = line.to > markEnd;
          if (active || !hasText) {
            push(from, markEnd, syntaxDeco);
          } else {
            push(from, markEnd, hiddenDeco);
          }
          return;
        }

        // 3. 列表与任务清单 (- / * / + / 1. / - [ ])
        if (name === "ListItem") {
          const line = doc.lineAt(from);
          const active = isActiveRange(view, line.from, line.to);
          const listMark = nodeRef.node.getChild("ListMark");
          const taskNode = nodeRef.node.getChild("Task");
          const taskMarker = taskNode?.getChild("TaskMarker");

          if (listMark && taskMarker && listMark.to <= line.to && taskMarker.to <= line.to) {
            const rawTask = doc.sliceString(taskMarker.from, taskMarker.to);
            const checked = /^\[[xX]\]$/.test(rawTask);
            if (active) {
              push(listMark.from, taskMarker.to, syntaxDeco);
            } else {
              push(
                listMark.from,
                taskMarker.to,
                Decoration.replace({
                  widget: new TaskCheckboxWidget(checked, taskMarker.from, taskMarker.to),
                }),
              );
            }
            if (checked) {
              const textStart =
                taskMarker.to < line.to && doc.sliceString(taskMarker.to, taskMarker.to + 1) === " "
                  ? taskMarker.to + 1
                  : taskMarker.to;
              if (textStart < line.to) {
                push(textStart, line.to, taskDoneDeco);
              }
            }
          } else if (listMark && listMark.to <= line.to) {
            const markerText = doc.sliceString(listMark.from, listMark.to);
            const isBullet = markerText === "-" || markerText === "*" || markerText === "+";
            const hasContent = line.to > listMark.to + 1;
            if (isBullet) {
              if (active || !hasContent) {
                push(listMark.from, listMark.to, syntaxDeco);
              } else {
                push(listMark.from, listMark.to, bulletReplaceDeco);
              }
            } else {
              push(listMark.from, listMark.to, active ? syntaxDeco : listMarkerDeco);
            }
          }
          return;
        }

        // 4. 分隔线 (--- / *** / ___)
        if (name === "HorizontalRule") {
          const line = doc.lineAt(from);
          if (isActiveRange(view, line.from, line.to)) {
            push(from, to, syntaxDeco);
          } else {
            push(from, to, hrReplaceDeco);
          }
          return;
        }

        // 5. 围栏代码块 (```lang ... ```)
        if (name === "FencedCode") {
          const startLineNum = doc.lineAt(from).number;
          const endLineNum = doc.lineAt(Math.max(from, to - 1)).number;
          for (let n = startLineNum; n <= endLineNum; n++) {
            const line = doc.line(n);
            const isStart = n === startLineNum;
            const isEnd = n === endLineNum;
            if (isStart && isEnd) {
              push(line.from, line.from, codeBlockSingleDeco);
            } else if (isStart) {
              push(line.from, line.from, codeBlockStartDeco);
            } else if (isEnd) {
              push(line.from, line.from, codeBlockEndDeco);
            } else {
              push(line.from, line.from, codeBlockLineDeco);
            }
            const isClosingFence =
              isEnd && !isStart && /^ {0,3}(`{3,}|~{3,})[ \t]*$/.test(line.text);
            if (isStart || isClosingFence) {
              push(line.from, line.from, fenceLineDeco);
              const active = isActiveRange(view, line.from, line.to);
              if (active) {
                push(line.from, line.to, syntaxDeco);
              } else {
                // 非活跃围栏行：隐藏反引号，若有语言名则以极轻提示保留
                const fenceMatch = /^ {0,3}(`{3,}|~{3,})[ \t]*(.*)$/.exec(line.text);
                if (fenceMatch) {
                  const fenceTokenEnd = line.from + line.text.indexOf(fenceMatch[1]) + fenceMatch[1].length;
                  const lang = fenceMatch[2].trim();
                  if (lang) {
                    const langStart = line.from + line.text.indexOf(lang, fenceTokenEnd - line.from);
                    pushHideOrSyntax(line.from, langStart, false);
                    push(langStart, line.to, syntaxDeco);
                  } else {
                    push(line.from, line.to, syntaxDeco);
                  }
                }
              }
            }
          }
          return false;
        }

        // 6. 行内粗体 (**text** / __text__)
        if (name === "StrongEmphasis") {
          const active = isActiveRange(view, from, to);
          push(from, to, strongDeco);
          let child = nodeRef.node.firstChild;
          while (child) {
            if (child.name === "EmphasisMark") {
              push(child.from, child.to, active ? syntaxDeco : hiddenDeco);
            }
            child = child.nextSibling;
          }
          return;
        }

        // 7. 行内斜体 (*text* / _text_)
        if (name === "Emphasis") {
          const active = isActiveRange(view, from, to);
          push(from, to, emDeco);
          let child = nodeRef.node.firstChild;
          while (child) {
            if (child.name === "EmphasisMark") {
              push(child.from, child.to, active ? syntaxDeco : hiddenDeco);
            }
            child = child.nextSibling;
          }
          return;
        }

        // 8. 行内删除线 (~~text~~)
        if (name === "Strikethrough") {
          const active = isActiveRange(view, from, to);
          push(from, to, delDeco);
          let child = nodeRef.node.firstChild;
          while (child) {
            if (child.name === "StrikethroughMark") {
              push(child.from, child.to, active ? syntaxDeco : hiddenDeco);
            }
            child = child.nextSibling;
          }
          return;
        }

        // 9. 行内代码 (`code`)
        if (name === "InlineCode") {
          const active = isActiveRange(view, from, to);
          let firstMarkEnd = from;
          let lastMarkStart = to;
          let child = nodeRef.node.firstChild;
          let markIndex = 0;
          while (child) {
            if (child.name === "CodeMark") {
              if (markIndex === 0) firstMarkEnd = child.to;
              lastMarkStart = child.from;
              markIndex++;
              push(child.from, child.to, active ? syntaxDeco : hiddenDeco);
            }
            child = child.nextSibling;
          }
          if (firstMarkEnd < lastMarkStart) {
            push(firstMarkEnd, lastMarkStart, inlineCodeDeco);
          }
          return false;
        }

        // 10. 链接 ([title](https://...))
        if (name === "Link") {
          const urlNode = nodeRef.node.getChild("URL");
          if (!urlNode) return;
          const url = doc.sliceString(urlNode.from, urlNode.to).trim();
          if (!SAFE_URL_RE.test(url)) return;

          const marks: { from: number; to: number; text: string }[] = [];
          let child = nodeRef.node.firstChild;
          while (child) {
            if (child.name === "LinkMark") {
              marks.push({
                from: child.from,
                to: child.to,
                text: doc.sliceString(child.from, child.to),
              });
            }
            child = child.nextSibling;
          }
          const openBracket = marks.find((m) => m.text === "[");
          const closeBracket = marks.find((m) => m.text === "]");
          if (!openBracket || !closeBracket || closeBracket.from <= openBracket.to) return;

          const active = isActiveRange(view, from, to);
          const linkTextDeco = Decoration.mark({
            class: "qb-cm-link",
            attributes: { "data-href": url, title: `按住 Ctrl 点击打开：${url}` },
          });
          push(openBracket.to, closeBracket.from, linkTextDeco);

          if (active) {
            push(openBracket.from, openBracket.to, syntaxDeco);
            push(closeBracket.from, to, syntaxDeco);
          } else {
            pushHideOrSyntax(openBracket.from, openBracket.to, false);
            pushHideOrSyntax(closeBracket.from, to, false);
            push(
              to,
              to,
              Decoration.widget({
                widget: new LinkOpenWidget(url, (targetUrl) => onOpenLinkRef.current(targetUrl)),
                side: 1,
              }),
            );
          }
          return false;
        }
      },
    });
  }

  return Decoration.set(decos, true);
}

export function createMarkdownLivePreviewExtensions({
  placeholderText,
  onDocChange,
  onCompositionStart,
  onCompositionEnd,
  onBlur,
  onOpenLinkRef,
}: {
  placeholderText: string;
  onDocChange: (nextDoc: string) => void;
  onCompositionStart: () => void;
  onCompositionEnd: (nextDoc: string) => void;
  onBlur: () => void;
  onOpenLinkRef: { current: (url: string) => void };
}): Extension[] {
  const livePreviewPlugin = ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;

      constructor(view: EditorView) {
        this.decorations = buildLivePreviewDecorations(view, onOpenLinkRef);
      }

      update(update: ViewUpdate) {
        if (
          update.docChanged ||
          update.viewportChanged ||
          update.selectionSet ||
          update.focusChanged
        ) {
          this.decorations = buildLivePreviewDecorations(update.view, onOpenLinkRef);
        }
      }
    },
    {
      decorations: (plugin) => plugin.decorations,
    },
  );

  const extensions: Extension[] = [
    markdown({ extensions: GFM }),
    history(),
    keymap.of([
      ...defaultKeymap,
      ...historyKeymap,
    ]),
    EditorView.lineWrapping,
    cmPlaceholder(placeholderText),
    EditorView.contentAttributes.of({
      "aria-label": "Markdown 批注",
      spellcheck: "false",
    }),
    livePreviewPlugin,
    EditorView.updateListener.of((update) => {
      if (update.docChanged) {
        onDocChange(update.state.doc.toString());
      }
    }),
    EditorView.domEventHandlers({
      compositionstart() {
        onCompositionStart();
      },
      compositionend(_event, view) {
        onCompositionEnd(view.state.doc.toString());
      },
      blur() {
        onBlur();
      },
      click(event) {
        if (!(event.ctrlKey || event.metaKey)) return;
        const target = event.target as HTMLElement | null;
        const linkEl = target?.closest<HTMLElement>("[data-href]");
        const url = linkEl?.dataset.href;
        if (url && SAFE_URL_RE.test(url)) {
          event.preventDefault();
          onOpenLinkRef.current(url);
        }
      },
    }),
  ];

  return extensions;
}
