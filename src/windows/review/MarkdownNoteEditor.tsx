import { EditorState, Transaction } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { BookOpen, Check, Pencil } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createMarkdownLivePreviewExtensions } from "./markdownLivePreview";
import { NoteMarkdownReader } from "./NoteMarkdownPreview";
import { useAutosavedText } from "./useAutosavedText";

const PLACEHOLDER = "添加批注（支持 Markdown）…";

export function MarkdownNoteEditor({
  value,
  onSave,
  onOpenLink,
}: {
  value: string;
  onSave: (value: string) => Promise<void>;
  onOpenLink: (url: string) => void;
}) {
  const { draft, saveState, updateDraft, flush, beginComposition, endComposition } =
    useAutosavedText(value, onSave);
  const [readOnlyMode, setReadOnlyMode] = useState(false);
  const editorHostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const focusOnMountRef = useRef(false);

  const callbacksRef = useRef({
    updateDraft,
    flush,
    beginComposition,
    endComposition,
    onOpenLink,
  });
  useLayoutEffect(() => {
    callbacksRef.current = {
      updateDraft,
      flush,
      beginComposition,
      endComposition,
      onOpenLink,
    };
  });

  const onOpenLinkRef = useRef(onOpenLink);
  useLayoutEffect(() => {
    onOpenLinkRef.current = onOpenLink;
  }, [onOpenLink]);

  const draftRef = useRef(draft);
  useLayoutEffect(() => {
    draftRef.current = draft;
  }, [draft]);

  useEffect(() => {
    if (readOnlyMode) return;
    const host = editorHostRef.current;
    if (!host) return;

    const extensions = createMarkdownLivePreviewExtensions({
      placeholderText: PLACEHOLDER,
      onDocChange: (next) => callbacksRef.current.updateDraft(next),
      onCompositionStart: () => callbacksRef.current.beginComposition(),
      onCompositionEnd: (next) => callbacksRef.current.endComposition(next),
      onBlur: () => callbacksRef.current.flush(),
      onOpenLinkRef,
    });

    const view = new EditorView({
      state: EditorState.create({
        doc: draftRef.current,
        extensions,
      }),
      parent: host,
    });
    viewRef.current = view;

    if (focusOnMountRef.current) {
      focusOnMountRef.current = false;
      view.focus();
    }

    return () => {
      view.destroy();
      viewRef.current = null;
    };
  }, [readOnlyMode]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view || readOnlyMode) return;
    const currentDoc = view.state.doc.toString();
    if (currentDoc !== draft) {
      view.dispatch({
        changes: { from: 0, to: currentDoc.length, insert: draft },
        annotations: Transaction.addToHistory.of(false),
      });
    }
  }, [draft, readOnlyMode]);

  const toggleReadOnlyMode = () => {
    if (readOnlyMode) {
      focusOnMountRef.current = true;
      setReadOnlyMode(false);
    } else {
      flush();
      setReadOnlyMode(true);
    }
  };

  return (
    <div
      className="qb-note mt-5"
      data-note-mode={readOnlyMode ? "reading" : "live"}
      data-note-value={draft}
    >
      <button
        type="button"
        className="qb-note-mode"
        title={readOnlyMode ? "切换到编辑模式（实时预览）" : "切换到阅读模式（只读）"}
        aria-label={readOnlyMode ? "切换到编辑模式（实时预览）" : "切换到阅读模式（只读）"}
        aria-pressed={readOnlyMode}
        onKeyDown={(event) => event.stopPropagation()}
        onClick={toggleReadOnlyMode}
      >
        {readOnlyMode ? <Pencil size={14} /> : <BookOpen size={15} />}
      </button>

      <div className="qb-note-body">
        {readOnlyMode ? (
          <NoteMarkdownReader value={draft} onOpenLink={onOpenLink} />
        ) : (
          <div ref={editorHostRef} className="qb-note-cm" />
        )}
      </div>

      {saveState !== "idle" && (
        <div className={`qb-note-status${saveState === "saved" ? " is-saved" : ""}`} role="status">
          {saveState === "saved" && <Check size={11} />}
          {saveState === "saving" ? "正在保存批注…" : "批注已自动保存"}
        </div>
      )}
    </div>
  );
}
