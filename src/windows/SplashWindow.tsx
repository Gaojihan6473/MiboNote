import { useEffect, useRef } from "react";
import { ipc } from "../shared/ipc";
import { applyTheme } from "../shared/theme";
import { MiboMark } from "./MiboMark";
import { letters } from "./dockMark";

function readAnchorYRatio(): number {
  const raw = new URLSearchParams(window.location.search).get("anchorY");
  const parsed = raw ? Number.parseFloat(raw) : Number.NaN;
  if (!Number.isFinite(parsed)) return 0.5;
  return Math.min(1, Math.max(0, parsed));
}

const smooth = (t: number) => t * t * (3 - 2 * t);
const out = (t: number) => 1 - (1 - t) ** 3;
const px = (n: number) => n + "px";

function createPainter(root: HTMLDivElement) {
  const card = root.querySelector<HTMLDivElement>(".qb-splash-card")!;
  const mark = card.querySelector("svg")!;
  const pages = Array.from(mark.querySelectorAll<SVGPathElement>(":scope > path"));
  const ribbon = mark.querySelector("g")!;
  const sheen = mark.querySelector("linearGradient")!;
  const word = root.querySelector<SVGElement>(".qb-splash-wordmark")!;
  const glyphs = Array.from(word.querySelectorAll("path"));
  const halo = root.querySelector<HTMLElement>(".qb-splash-halo")!;
  const anchor = readAnchorYRatio();
  const mid = innerHeight / 2 - 20;

  return (ms: number) => {
    const phase = (start: number, duration: number) => Math.max(0, Math.min(1, (ms - start) / duration));
    const enter = out(phase(0, 392));
    const shrink = smooth(phase(1446, 618));
    const lift = 1 - shrink;
    const t = phase(1460, 656);
    const u = t * t * (6 - 8 * t + 3 * t * t);
    const dock = smooth(phase(2116, 184));
    const height = 128 - 84 * shrink;
    const radius = 30 - 16 * shrink;
    const right = px(radius * (1 - dock));
    Object.assign(card.style, {
      left: "auto",
      right: px((innerWidth / 2 - 22) * (1 - u) + 22 - height / 2),
      top: px(mid - height / 2 + (innerHeight * anchor - mid) * u - 12 * Math.sin(Math.PI * u) + 10 * (1 - enter)),
      width: px(height - 18 * dock),
      height: px(height),
      opacity: enter,
      transform: enter === 1 ? "none" : "scale(" + (.94 + .06 * enter) + ")",
      borderRadius: [px(radius), right, right, px(radius)].join(" "),
      borderRightWidth: dock > 0 ? "0" : "1px",
      boxShadow: `0 ${10 * lift}px ${24 * lift}px ${-5 * lift}px rgba(25,20,13,${.18 * lift}), var(--shadow-dock)`,
    });
    const size = px(128 * .787 * (1 - shrink) + 30 * shrink);
    // Reuse the edge inset at rest, including fractional-DPI border rounding.
    card.style.justifyContent = dock > 0 ? "flex-start" : "center";
    Object.assign(mark.style, {
      width: size, height: size, opacity: 1 - .28 * dock,
      marginLeft: dock > 0 ? "var(--dock-mark-inset)" : "0",
    });
    pages.forEach((page, index) => {
      const start = 60 + 68 * index;
      const angle = (index ? 76 : -76) * (1 - out(phase(start, 560)));
      page.style.transform = "perspective(320px) rotateY(" + angle + "deg)";
      page.style.opacity = String(phase(start, 140));
    });
    const dy = -32 * (1 - out(phase(394, 373))) + 1.35 * Math.sin(Math.PI * phase(660, 196));
    ribbon.style.transform = "translateY(" + dy + "%)";
    ribbon.style.opacity = String(phase(410, 125));
    sheen.setAttribute("gradientTransform", "translate(0 " + (64 - 63 * phase(755, 407)) + ")");

    const settle = out(phase(485, 390));
    const fade = smooth(phase(1160, 185));
    word.style.opacity = String(smooth(phase(485, 220)) * (1 - fade));
    word.style.top = px(mid + 64 + 14 + 4 * (1 - settle) - 2 * fade);
    // Track from the centre in SVG units. Keep the outlines at their original weight.
    const tracking = 2.75 * (540 / 121) * (1 - settle);
    glyphs.forEach((glyph, i) => {
      const x = letters[i][0] + (i - (glyphs.length - 1) / 2) * tracking;
      glyph.setAttribute("transform", `translate(${x})`);
    });
    halo.style.opacity = String((.46 + .3 * Math.sin(Math.PI * phase(430, 750))) * enter * (1 - fade));
    root.dataset.elapsed = String(ms);
  };
}

export function SplashWindow() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let active = true;
    let frame = 0;
    const finish = () => {
      if (!active) return;
      active = false;
      void ipc.finishSplash().catch(() => {});
    };
    const start = async () => {
      const settings = await ipc.getSettings().catch(() => null);
      if (!active || !root.current) return;
      if (settings?.edgeHidden || matchMedia("(prefers-reduced-motion: reduce)").matches) return finish();
      applyTheme(settings?.theme ?? "system");
      const paint = createPainter(root.current);
      await ipc.splashReady().catch(() => {});
      if (!active) return;
      const epoch = performance.now();
      const tick = (now: number) => {
        const ms = Math.max(0, Math.min(2300, now - epoch));
        paint(ms);
        frame = requestAnimationFrame(ms < 2300 ? tick : finish);
      };
      frame = requestAnimationFrame(tick);
    };
    void start();
    return () => {
      active = false;
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div ref={root} className="qb-splash pointer-events-none fixed inset-0 overflow-hidden">
      <div className="qb-splash-halo" />
      <svg className="qb-splash-wordmark" viewBox="0 14 540 90" fillRule="evenodd" aria-label="Mibo Note">
        {letters.map(([x, d]) => <path key={d + x} d={d} transform={"translate(" + x + ")"} />)}
      </svg>
      <div className="qb-splash-card">
        <MiboMark className="mibo-launch" launch />
      </div>
    </div>
  );
}
