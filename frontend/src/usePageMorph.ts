import { useLayoutEffect, useRef } from "react";

type Point = [number, number];
type Shape = Point[][];
type Box = { x: number; y: number; w: number; h: number };
type Part = { box: Box; el: HTMLElement };
const count = 48;
const sequence = (fn: (u: number) => Point) =>
  Array.from({ length: count + 1 }, (_, i) => fn(i / count));
const timing = { duration: 530, easing: "cubic-bezier(.45,0,.17,1)" };

// Keep all coordinates relative to the folding console's lower edge.
function capture(root: HTMLElement) {
  const base = root.getBoundingClientRect();
  const box = (el: Element): Box => {
    const b = el.getBoundingClientRect();
    return {
      x: b.left - base.left,
      y: b.top - base.top,
      w: b.width,
      h: b.height,
    };
  };
  const parts = new Map<string, Part>();
  const add = (key: string, selector: string) => {
    root
      .querySelector<HTMLElement>(".pagePanel")!
      .querySelectorAll<HTMLElement>(selector)
      .forEach((el, i) => {
        const rect = box(el);
        if (rect.w && rect.h) parts.set(key + i, { el, box: rect });
      });
  };
  add(
    "heading",
    ".services .heading h2,.world h2,.pagePanel > .card > h2:first-child,.pagePanel > .card > .heading h2",
  );
  add(
    "tool",
    ".search,.regionalControls select,.pagePanel > .card > .heading a,.relief .viewTools",
  );
  add("subhead", ".regionalControls h2,.history + h2,aside h2");
  add(
    "row",
    ".services button.line,.analysis,.countries button,.pagePanel > .card > .incident,.pagePanel > .card > .empty",
  );
  add(
    "metric",
    ".metrics > div,.sampleDetail > div,.sampleMeta,.history + h2 + p,.eventNote",
  );
  add(
    "note",
    ".line.labels,.sampleNote,.transport,.pagePanel > aside,.regions details",
  );
  add("graphic", ".history,.worldChart");
  const el = root.querySelector(
    ".sphere,.globe img,.globe,.terrain,.history,.pagePanel > .card > .empty svg",
  );
  const graphic = el?.closest(".globe")?.querySelector(".sphere,img") || el;
  // Sample the actual SVG geometry, including the current camera projection.
  function sample(path: SVGPathElement) {
    const length = path.getTotalLength(),
      matrix = path.getScreenCTM();
    if (!length || !matrix) return null;
    return sequence((u) => {
      const point = path.getPointAtLength(length * u).matrixTransform(matrix);
      return [point.x - base.left, point.y - base.top];
    });
  }
  const paths = Array.from(
    root.querySelectorAll<SVGPathElement>(
      ".spark path,.terrain .profile,.pagePanel > .card > .empty svg path",
    ),
  )
    .filter(
      (p) =>
        p.getScreenCTM() && p.closest("svg")!.getBoundingClientRect().width > 0,
    )
    .map(sample)
    .filter((line): line is Point[] => !!line);
  const rows = Array.from(
    root.querySelectorAll(".strip,.meter,.pagePanel > .card > .incident"),
  )
    .filter((el) => el.getBoundingClientRect().width)
    .map(box);
  const shape: Shape = Array.from({ length: 10 }, (_, i) => {
    if (graphic?.closest(".globe")) {
      const b = box(graphic);
      const lat = ((i - 4.5) * Math.PI) / 11;
      return sequence((u) => {
        const theta = u * 2 * Math.PI;
        const x = Math.cos(theta) * Math.cos(lat),
          y = Math.sin(lat) * 0.92 + Math.sin(theta) * Math.cos(lat) * 0.37;
        return [
          b.x + b.w * (0.5 + 0.46 * x - 0.14 * y),
          b.y + b.h * (0.5 + 0.14 * x + 0.46 * y),
        ];
      });
    }
    if (paths.length)
      return paths[
        Math.min(paths.length - 1, Math.floor((i * paths.length) / 10))
      ];
    const b = rows[i % rows.length] || {
      x: 0,
      y: 12 + i * 6,
      w: base.width,
      h: 2,
    };
    return sequence((u) => [b.x + b.w * u, b.y + b.h * 0.5]);
  });
  return { parts, shape, height: base.height, width: base.width };
}

type Snapshot = ReturnType<typeof capture>;
export function usePageMorph(page: string, reduced: boolean | null) {
  const root = useRef<HTMLDivElement>(null);
  const before = useRef<Snapshot | null>(null);
  const current = useRef<Shape | null>(null);
  const animations = useRef<Animation[]>([]);
  const prepare = () => {
    if (!root.current || reduced) return;
    const frame = capture(root.current);
    before.current = { ...frame, shape: current.current ?? frame.shape };
  };
  useLayoutEffect(() => {
    const previous = before.current;
    before.current = null;
    const host = root.current;
    if (!previous || !host || reduced) return;
    const next = capture(host);
    const running = animations.current;
    function animate(
      el: HTMLElement,
      frames: Keyframe[],
      duration = timing.duration,
    ) {
      running.push(el.animate(frames, { ...timing, duration, fill: "both" }));
    }
    animate(host, [
      { height: previous.height + "px" },
      { height: next.height + "px" },
    ]);
    // Match like sections first. Unpaired rows originate at the nearest available row.
    const rows = [...previous.parts].filter(([id]) => id.startsWith("row"));
    for (const [key, { el, box: b }] of next.parts) {
      const row = key.startsWith("row");
      const source =
        previous.parts.get(key) ?? (row ? rows.at(-1)?.[1] : undefined);
      const a = key.startsWith("subhead") ? undefined : source?.box;
      const isGraphic = key.startsWith("graphic");
      if (isGraphic) {
        animate(el, [
          { opacity: 0, offset: 0 },
          { opacity: 0, offset: 0.7 },
          { opacity: 1 },
        ]);
        continue;
      }
      const sx = a ? Math.min(1.4, Math.max(0.53, a.w / b.w)) : 0.92;
      const sy = a ? Math.min(1.25, Math.max(0.68, a.h / b.h)) : 0.9;
      const dx = a ? a.x - b.x : 0,
        dy = a ? a.y - b.y : -16;
      animate(el, [
        {
          transformOrigin: "0 0",
          transform:
            "translate(" + dx + "px," + dy + "px) scale(" + sx + "," + sy + ")",
          opacity: 0,
        },
        { opacity: row ? 0.09 : 0.42, offset: 0.44 },
        { transformOrigin: "0 0", transform: "none", opacity: 1 },
      ]);
    }
    // Let the departing labels travel to their counterparts without keeping
    // another live page, another WebGL context or duplicate controls mounted.
    const ghost = document.createElement("div");
    ghost.className = "morphGhost";
    ghost.inert = true;
    ghost.setAttribute("aria-hidden", "true");
    host.append(ghost);
    for (const [key, part] of previous.parts) {
      if (key.startsWith("graphic") || part.box.y > innerHeight) continue;
      const a = part.box,
        b = next.parts.get(key)?.box;
      const clone = part.el.cloneNode(true) as HTMLElement;
      clone.removeAttribute("id");
      clone
        .querySelectorAll("canvas,svg.spark")
        .forEach((node) => node.remove());
      Object.assign(clone.style, {
        position: "absolute",
        margin: "0",
        left: a.x + "px",
        top: a.y + "px",
        width: a.w + "px",
        height: a.h + "px",
        overflow: "hidden",
      });
      ghost.append(clone);
      animate(
        clone,
        [
          { opacity: 1, transform: "none" },
          {
            opacity: 0,
            transform:
              "translate(" +
              ((b?.x ?? a.x) - a.x) * 0.45 +
              "px," +
              ((b?.y ?? a.y - 30) - a.y) * 0.45 +
              "px) scale(.94)",
          },
        ],
        280,
      );
    }
    const canvas = document.createElement("canvas");
    const height = Math.min(
      Math.max(previous.height, next.height),
      innerHeight * 1.4,
    );
    const ratio = Math.min(2, devicePixelRatio);
    canvas.width = next.width * ratio;
    canvas.height = height * ratio;
    canvas.style.width = next.width + "px";
    canvas.style.height = height + "px";
    ghost.append(canvas);
    const ctx = canvas.getContext("2d")!;
    ctx.scale(ratio, ratio);
    const colors = getComputedStyle(host);
    const accent = colors.getPropertyValue("--accent"),
      ink = colors.getPropertyValue("--fg");
    const start = performance.now();
    let frame = 0;
    const paint = (time: number) => {
      const t = Math.min(1, Math.max(0, (time - start) / 530));
      const k = t * t * (3 - 2 * t);
      ctx.clearRect(0, 0, next.width, height);
      current.current = previous.shape.map((line, i) => {
        const target = next.shape[i];
        ctx.beginPath();
        const result = line.map(([x, y], j): Point => {
          const px = x + (target[j][0] - x) * k,
            py = y + (target[j][1] - y) * k;
          ctx.lineTo(px, py);
          return [px, py];
        });
        ctx.strokeStyle = i === 9 ? accent : ink;
        ctx.lineWidth = i === 9 ? 1.8 : 1;
        ctx.globalAlpha = (i === 9 ? 0.94 : 0.34) * Math.min(1, (1 - t) * 3);
        ctx.stroke();
        return result;
      });
      if (t < 1) frame = requestAnimationFrame(paint);
      else stop();
    };
    function stop() {
      cancelAnimationFrame(frame);
      running.splice(0).forEach((anim) => anim.cancel());
      ghost.remove();
      current.current = null;
    }
    paint(start);
    window.addEventListener("resize", stop, { once: true });
    return () => {
      window.removeEventListener("resize", stop);
      stop();
    };
  }, [page, reduced]);
  return { root, prepare };
}
