import { useLayoutEffect, useRef, useState } from "react";
import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { AppIcon } from "./Icons";

import { contours } from "./Contours";
type Port = {
  latency?: number;
  events?: number;
  name: string;
  state: string;
  reading: string;
};
type Props = {
  ports: Port[];
  highlight: string;
  mark: (name: string) => void;
  open: (name: string) => void;
  checking: boolean;
  compact: boolean;
  page?: string;
  round: number;
};
const colors: Record<string, string> = {
  Up: "#63efaa",
  Down: "#ff4629",
  Slow: "#ffc052",
  Unknown: "#98a0a0",
};
const labels: Record<string, string> = {
  Up: "Operational",
  Down: "Unreachable",
  Slow: "Degraded",
  Unknown: "Unknown",
};

// The keyboard targets and the model share a 1000 × 440 orthographic viewport.
// Place labels on the top of each switch as it rises, depresses or changes rows.
function mount(canvas: HTMLCanvasElement, keys: HTMLElement, first: Props) {
  const context = canvas.getContext("webgl2", { alpha: true, antialias: true });
  if (!context) return null;
  const renderer = new T.WebGLRenderer({
    canvas,
    context,
    antialias: true,
    alpha: true,
  });
  const scene = new T.Scene();
  const ink = contours(scene);
  const cam = new T.OrthographicCamera(-500, 500, 220, -220, 1, 2400);
  cam.position.set(0, 800, 600);
  cam.lookAt(0, 0, 0);
  scene.add(new T.HemisphereLight(0xffffff, 0xc6cbcc, 1.69));
  const sun = new T.DirectionalLight(0xfffcf8, 1.86);
  sun.position.set(-350, 640, 180);
  scene.add(sun);
  const shapes = new Map<string, T.BufferGeometry>();
  function block(
    parent: T.Object3D,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    color: string,
    rad = 0,
    lit = true,
  ) {
    const key = [w, h, d, rad].join();
    if (!shapes.has(key))
      shapes.set(
        key,
        rad
          ? new RoundedBoxGeometry(w, h, d, 2, rad)
          : new T.BoxGeometry(w, h, d),
      );
    const mat = lit
      ? new T.MeshStandardMaterial({ color, roughness: 0.67 })
      : new T.MeshBasicMaterial({ color });
    const mesh = new T.Mesh(shapes.get(key), mat);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }
  const rails = new T.Group();
  scene.add(rails);
  for (const z of [-10, 0, 10])
    block(rails, 960, 1, 2, 0, 0, z, "#56605c", 0, false);
  const tracer = block(rails, 54, 2, 4, 0, 1, 0, "#94ffc9", 0, false);
  const units = first.ports.map((_, i) => {
    const base = new T.Group(),
      key = new T.Group();
    scene.add(base);
    base.add(key);
    block(base, 169, 10, 179, 0, -2, 0, "#0b0e0d", 7);
    block(base, 161, 6, 169, 0, 4, 0, "#363d3b", 8);
    block(base, 155, 6, 163, 0, 8, 0, "#0b0c0c", 8);
    const rim = block(base, 149, 5, 158, 0, 11, 0, "#262c28", 6, false);
    block(key, 138, 23, 142, 0, -16, 0, "#333736", 7);
    const side = block(key, 144, 22, 151, 0, -6, 0, "#a9aaa3", 10);
    const cap = block(key, 140, 17, 147, 0, 4, 0, "#f6f6ef", 10);
    const light = block(key, 58, 5, 5, 0, -7, 76, "#63efaa", 2, false);

    const strip = block(key, 8, 2, 8, 51, 13, -49, "#63efaa", 1, false);
    const lead = block(scene, 3, 1, 46, 0, 0, 0, "#636864", 0, false);
    return {
      base,
      key,
      side,
      cap,
      light,
      strip,
      rim,
      lead,
      el: keys.children[i] as HTMLElement,
      position: new T.Vector3(),
    };
  });
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  let frame = 0,
    settleAt = 0,
    sweepAt = -Infinity,
    last = 0,
    props = first,
    initialized = false;
  const deck = keys.parentElement!;
  const destination = (p: Props) =>
    new T.Vector3(
      +(p.page === "Analytics"),
      +(p.page === "Regions"),
      +(p.page === "Incidents"),
    );
  const shape = destination(first),
    source = shape.clone();
  let goal = shape.clone();
  let layout = first.compact ? 1 : 0;
  let origin = layout,
    changedAt = -Infinity;
  let bufferWidth = 0;
  function draw(time: number) {
    frame = 0;
    if (!canvas.isConnected || document.hidden) return;
    const still = reduce.matches || time >= settleAt;
    const blend = still ? 1 : 1 - Math.exp(-Math.min(50, time - last) / 80);
    last = time;
    // Drive the viewport and key positions from one interruptible timeline.
    const progress = still ? 1 : clamp((time - changedAt) / 470);
    const ease = progress * progress * (3 - 2 * progress);
    shape.lerpVectors(source, goal, ease);
    const peak = Math.max(1, ...props.ports.map((p) => p.latency || 0));
    const levels = props.ports.map((p) => Math.sqrt((p.latency || 0) / peak));
    const events = props.ports.map((p) => p.events || 0);
    const destination = props.compact ? 1 : 0;
    layout =
      origin +
      (destination - origin) * progress * progress * (3 - 2 * progress);
    // Move the two banks apart horizontally before merging their rows.
    // Both directions follow the same path, including mid-flight reversals.
    const spread = clamp(layout / 0.6);
    const merge = clamp((layout - 0.57) / 0.43);
    // Unfold the destination only once the two banks clear each other.
    const a = shape.x * merge,
      r = shape.y * merge,
      t = shape.z * merge;
    const scale = 1 - 0.46 * spread - 0.09 * r;
    ink.draw(a, r, t, levels, events);
    deck.style.setProperty("--key-scale", String(scale));
    const labels = clamp(1 - spread * 4);
    deck.style.setProperty("--label-opacity", String(labels));
    deck.style.setProperty("--icon-size", 3.5 + labels * 1.1 + "cqw");
    const phase = clamp((time - sweepAt) / 800);
    rails.visible = layout < 0.5;
    tracer.visible = !still && phase < 1;
    tracer.position.x = phase * 920 - 460;
    const height = 440 - 66 * spread - 132 * merge;
    deck.style.aspectRatio = "1000 / " + height;
    cam.top = height / 2;
    cam.bottom = -height / 2;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    units.forEach(
      ({ key, base, side, cap, rim, light, strip, lead, el, position }, i) => {
        const port = props.ports[i],
          failed = port.state === "Down" || port.state === "Slow";
        const hot = port.name === props.highlight;
        const column = (i - 4.5) * 98;
        const wing =
          Math.sign(i - 4.5) * (133 + (Math.abs(i - 4.5) - 0.5) * 83);
        const x =
          ((i % 5) - 2) * 190 * (1 - spread) +
          column * spread +
          r * (wing - column);
        const sign = i < 5 ? -1 : 1;
        const lift =
          a * (levels[i] * 103 - 50) +
          r * (42 - 6 * Math.pow(Math.abs(i - 4.5) - 2.5, 2) * 3) +
          t * 20;
        const z = sign * 125 * (1 - merge) + 14 - lift / 0.8;
        base.position.set(x, 0, z);
        base.scale.setScalar(scale);
        lead.position.set(x, 0.2, sign * 24);
        lead.visible = rails.visible;
        const rest = failed ? 22 : 36;
        const target = rest + (hot ? 14 : 0) + (props.checking ? 5 : 0);
        key.position.y = initialized
          ? key.position.y + (target - key.position.y) * blend
          : target;
        const color = colors[port.state];
        light.material.color.set(color);
        strip.material.color.set(
          port.state === "Up" ? "#087b54" : failed ? "#742711" : "#767d78",
        );
        lead.material.color.set(failed || hot ? color : "#606965");
        rim.material.color.set(failed ? color : hot ? "#70cfa9" : "#171c1a");
        cap.material.color.set(
          port.state === "Down"
            ? "#ff522f"
            : port.state === "Slow"
              ? "#ffbd42"
              : hot
                ? "#ffffff"
                : port.state === "Unknown"
                  ? "#aeb2b0"
                  : "#edeee9",
        );
        side.material.color.set(failed ? "#98371b" : "#adb2ad");
        // Keep the pointer target at rest. Only the printed legend follows the cap.
        position.set(x, (rest + 12) * scale, z - 2 * scale).project(cam);
        const labelOffset =
          (rest - key.position.y) * scale * cam.matrixWorldInverse.elements[5];
        el.style.setProperty("--lift", labelOffset / 10 + "cqw");
        el.style.left = (position.x + 1) * 50 + "%";
        el.style.top = (1 - position.y) * 50 + "%";
        el.style.width = 14 * scale + 2 * merge + "%";
        el.style.height = ((113 * scale + 28 * merge) / height) * 100 + "%";
      },
    );
    initialized = true;
    renderer.render(scene, cam);
    if (!still) frame = requestAnimationFrame(draw);
  }
  function schedule(sweep = false) {
    const t = performance.now();
    // Pointer changes must never start or rewind the check indicator.
    if (sweep) sweepAt = t;
    settleAt = Math.max(t + 440, changedAt + 480, sweepAt + 820);
    if (!frame) frame = requestAnimationFrame(draw);
  }
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    // Reuse the drawing buffer while the deck folds.
    if (bufferWidth === w) return;
    bufferWidth = w;
    renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    renderer.setSize(w, Math.ceil(w * 0.44), false);
    schedule();
  }
  const obs = new ResizeObserver(resize);
  obs.observe(canvas);
  resize();
  const resume = () => {
    if (!document.hidden) schedule();
  };
  document.addEventListener("visibilitychange", resume);
  return {
    update(next: Props) {
      const sweep =
        next.round !== props.round ||
        next.checking !== props.checking ||
        next.ports.some((p, i) => p.state !== props.ports[i].state);
      if (next.page !== props.page || next.compact !== props.compact) {
        source.copy(shape);
        goal = destination(next);
        origin = layout;
        changedAt = performance.now();
      }
      props = next;
      schedule(sweep);
    },
    dispose() {
      obs.disconnect();
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", resume);
      scene.traverse((obj) => {
        if (obj instanceof T.Mesh) obj.material.dispose();
      });
      shapes.forEach((g) => g.dispose());
      ink.dispose();
      renderer.dispose();
    },
  };
}
const clamp = (x: number) => Math.max(0, Math.min(x, 1));
export default function Deck(props: Props) {
  const canvas = useRef<HTMLCanvasElement>(null),
    keys = useRef<HTMLDivElement>(null);
  const model = useRef<ReturnType<typeof mount>>(null);
  const [flat, fallback] = useState(false);
  const { ports, highlight, mark, open, checking, compact, round } = props;
  const states = ports
    .map((p) => [p.state, p.latency, p.events].join(":"))
    .join();
  useLayoutEffect(() => {
    const el = canvas.current!;
    const lost = () => fallback(true);
    el.addEventListener("webglcontextlost", lost);
    try {
      model.current = mount(el, keys.current!, props);
      if (!model.current) lost();
    } catch {
      lost();
    }
    return () => {
      el.removeEventListener("webglcontextlost", lost);
      model.current?.dispose();
    };
  }, []);
  useLayoutEffect(() => {
    model.current?.update(props);
  }, [highlight, checking, compact, round, states, props.page]);
  return (
    <div
      data-view={props.page}
      className={"deck" + (flat ? " flat" : "") + (compact ? " compact" : "")}
    >
      <canvas ref={canvas} aria-hidden="true" />
      <div className="keycaps" ref={keys}>
        {ports.map((p) => (
          <button
            key={p.name}
            data-state={p.state}
            aria-label={p.name + " · " + labels[p.state] + " · " + p.reading}
            onPointerEnter={() => mark(p.name)}
            onPointerLeave={() => mark("")}
            onFocus={() => mark(p.name)}
            onBlur={() => mark("")}
            onClick={() => open(p.name)}
          >
            <AppIcon name={p.name} />
            <span>{p.name}</span>
            <b>
              {p.state === "Down"
                ? "DOWN"
                : p.state === "Slow"
                  ? "SLOW"
                  : p.reading}
            </b>
          </button>
        ))}
      </div>
    </div>
  );
}
