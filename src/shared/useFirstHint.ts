import { useCallback, useLayoutEffect, useState } from "react";

type Hint =
  | "capture"
  | "screenshot"
  | "group"
  | "page"
  | "star"
  | "settingsTour"
  | "workbenchTour";
const seen = new Set<Hint>();

// 只保存是否展示过。存储不可用时，当前 WebView 内仍然只显示一次。
// explicitDismissOnly 为 true 时，仅在显式调用 dismiss() 后才持久化并永久隐藏，离开场景只临时收起。
export function useFirstHint(
  name: Hint,
  eligible: boolean,
  options?: { explicitDismissOnly?: boolean },
) {
  const explicitDismissOnly = options?.explicitDismissOnly ?? false;
  const key = `mibo.hint.${name}`;
  const legacyKey = `querybeacon.hint.${name}`;
  const [state, setState] = useState(() => {
    if (seen.has(name)) return "done";
    try {
      if (localStorage.getItem(key) || localStorage.getItem(legacyKey)) return "done";
    } catch {
      // WebView storage may be disabled.
    }
    return "waiting";
  });
  const markSeen = useCallback(() => {
    if (seen.has(name)) return;
    seen.add(name);
    try {
      localStorage.setItem(key, "1");
    } catch {
      // Keep the in-memory marker.
    }
  }, [key, name]);
  const dismiss = useCallback(() => {
    markSeen();
    setState("done");
  }, [markSeen]);

  useLayoutEffect(() => {
    if (explicitDismissOnly) return;
    if (state === "waiting" && eligible) {
      markSeen();
      setState("visible");
    } else if (state === "visible" && !eligible) {
      setState("done");
    }
  }, [explicitDismissOnly, markSeen, eligible, state]);

  const visible = explicitDismissOnly
    ? eligible && state !== "done"
    : eligible && state === "visible";

  return [visible, dismiss] as const;
}
