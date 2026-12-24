import { memo, useState, useMemo, useRef, useLayoutEffect } from "react";
import * as THREE from "three";
import {
  ArrowCounterClockwise,
  ArrowsOutSimple,
  ArrowsInSimple,
} from "@phosphor-icons/react";

type Reading = {
  name: string;
  ms: number | null;
  series: [number, number | null][];
};
type Props = {
  items: Reading[];
  light: boolean;
  open: (s: string) => void;
  highlight: string;
  mark: (s: string) => void;
};
const W = 800,
  H = 238,
  steps = 20;
const home = { yaw: 0.25, pitch: 0.235 };
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const fmt = (t: number) =>
  new Date(t * 1000).toLocaleTimeString([], { hour12: false });
const index = (i: number) => String(i + 1).padStart(2, "0");

// Each slice contains simultaneous readings. Interpolation is confined to
// neighboring services with values. The dots are the actual observations.
function relief(items: Reading[]) {
  const times = items[0].series.slice(-36).map(([t]) => t);
  const values = items.map((s) =>
    s.series.slice(-times.length).map((p) => p[1]),
  );
  const max = Math.max(1, ...values.flat().map((v) => v ?? 0));
  const rows = times.map((t, j) => {
    const z = times.length === 1 ? 0 : 140 * ((2 * j) / (times.length - 1) - 1);
    const heights = values.map((row) =>
      row[j] == null ? null : 136 * Math.sqrt(row[j]! / max),
    );
    const knots = heights.map(
      (h, i) => new THREE.Vector3(76 * (i - 4.5), h ?? 0, z),
    );
    const points: (THREE.Vector3 | null)[] = [];
    for (let i = 0; i < knots.length - 1; i++) {
      const a = heights[i],
        b = heights[i + 1];
      for (let k = 0; k < steps; k++) {
        if (a === null || b === null) {
          points.push(null);
          continue;
        }
        const u = k / steps,
          smooth = u * u * (3 - 2 * u);
        points.push(
          new THREE.Vector3(knots[i].x + u * 76, a + (b - a) * smooth, z),
        );
      }
    }
    points.push(heights.at(-1) === null ? null : knots.at(-1)!);
    return { t, knots, points };
  });
  const positions: number[] = [],
    uv: number[] = [],
    faces: number[] = [];
  rows.forEach(({ points }, r) =>
    points.forEach((p, c) => {
      const n = positions.length / 3;
      positions.push(p?.x ?? 0, p?.y ?? 0, p?.z ?? 0);
      uv.push(c / steps, r);
      const prev = rows[r - 1]?.points;
      if (p && c && points[c - 1] && prev?.[c] && prev[c - 1]) {
        const a = n - points.length;
        faces.push(a - 1, n - 1, n, a - 1, n, a);
      }
    }),
  );
  return { rows, values, positions, uv, faces };
}

function cameraFor({ yaw, pitch }: typeof home) {
  const camera = new THREE.OrthographicCamera(
    -W / 2,
    W / 2,
    H / 2,
    -H / 2,
    1,
    3000,
  );
  const target = new THREE.Vector3(0, 68, 0);
  camera.position
    .setFromSphericalCoords(1200, Math.PI / 2 - pitch, yaw)
    .add(target);
  camera.lookAt(target);
  camera.updateMatrixWorld();
  const depth = 342 * Math.abs(Math.sin(yaw)) + 140 * Math.cos(yaw);
  camera.zoom = Math.min(
    1.045,
    106 / (depth * Math.sin(pitch) + 68 * Math.cos(pitch)),
  );
  camera.updateProjectionMatrix();
  return camera;
}

// One draw call. Screen-space derivatives keep the printed lines fine
// through rotations, regardless of device pixel density.
const vertexShader = `
 varying vec2 grid;
 void main(){
   grid=uv;
   gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }`;
const fragmentShader = `
 varying vec2 grid;
 uniform vec3 ink,paper;
 uniform float density;
 float line(float u,float width){
   float dx=max(fwidth(u),0.00001);
   float d=abs(fract(u+0.5)-0.5)/dx;
   return (1.-smoothstep(width-.5,width+.5,d))*min(1.,.8/dx);
 }
 void main(){
   float slice=line(grid.y,.5*density);
   float thread=line(grid.x*6.,.31*density);
   float rib=line(grid.x,.5*density);
   float amount=max(slice*.86,max(thread*.22,rib*.48));
   gl_FragColor=vec4(mix(paper,ink,amount),1.);
 }`;

function useSurface(
  model: ReturnType<typeof relief>,
  camera: THREE.OrthographicCamera,
  light: boolean,
) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const renderer = useRef<THREE.WebGLRenderer | null>(null);
  const [fallback, setFallback] = useState(false);
  useLayoutEffect(() => {
    const el = canvas.current!;
    function lost(e: Event) {
      e.preventDefault();
      setFallback(true);
    }
    const restored = () => setFallback(false);
    el.addEventListener("webglcontextlost", lost);
    el.addEventListener("webglcontextrestored", restored);
    try {
      const context = el.getContext("webgl2", { alpha: true, antialias: true });
      if (!context) throw Error();
      renderer.current = new THREE.WebGLRenderer({
        canvas: el,
        context,
        alpha: true,
        antialias: true,
      });
    } catch {
      setFallback(true);
    }
    return () => {
      el.removeEventListener("webglcontextlost", lost);
      el.removeEventListener("webglcontextrestored", restored);
      renderer.current?.dispose();
      renderer.current = null;
    };
  }, []);
  const mesh = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(model.positions, 3),
    );
    g.setAttribute("uv", new THREE.Float32BufferAttribute(model.uv, 2));
    g.setIndex(model.faces);
    const mat = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      side: THREE.DoubleSide,
      uniforms: {
        ink: { value: new THREE.Color() },
        paper: { value: new THREE.Color() },
        density: { value: 1 },
      },
    });
    return new THREE.Mesh(g, mat);
  }, [model]);
  useLayoutEffect(
    () => () => {
      mesh.geometry.dispose();
      mesh.material.dispose();
    },
    [mesh],
  );
  useLayoutEffect(() => {
    const r = renderer.current;
    if (!r || fallback) return;
    const u = mesh.material.uniforms;
    u.ink.value.set(light ? "#171b18" : "#f4f3ea").convertLinearToSRGB();
    u.paper.value.set(light ? "#f7f7f1" : "#191b19").convertLinearToSRGB();
    const draw = () => {
      const width = r.domElement.clientWidth;
      if (!width) return;
      u.density.value = Math.min(2, devicePixelRatio);
      const w = Math.round(width * u.density.value),
        h = Math.round(((width * H) / W) * u.density.value);
      if (r.domElement.width !== w || r.domElement.height !== h)
        r.setSize(w, h, false);
      r.render(mesh, camera);
    };
    draw();
    const obs = new ResizeObserver(() => {
      if (
        Math.round(r.domElement.clientWidth * u.density.value) !==
        r.domElement.width
      )
        draw();
    });
    obs.observe(r.domElement);
    return () => obs.disconnect();
  }, [camera, mesh, light, fallback]);
  return { canvas, fallback };
}
function Relief({ items, light, open, highlight, mark }: Props) {
  const model = useMemo(() => relief(items), [items]);
  const [angle, rotate] = useState(home);
  const [held, hold] = useState<number | null>(null);
  const [large, enlarge] = useState(false);
  const camera = useMemo(() => cameraFor(angle), [angle]);
  const { canvas, fallback } = useSurface(model, camera, light);
  const { rows, values } = model;
  const pinned = rows.findIndex((r) => r.t === held);
  const j = pinned < 0 ? rows.length - 1 : pinned;
  const row = rows[j];
  const selected = items.findIndex((i) => i.name === highlight);
  const project = (p: THREE.Vector3) => {
    const v = p.clone().project(camera);
    return [((v.x + 1) * W) / 2, ((1 - v.y) * H) / 2];
  };
  const drag = useRef({ x: 0, y: 0, angle: home, moved: false });
  const trace = (r: typeof row) => {
    let gap = true;
    return r.points
      .map((p) => {
        if (!p) {
          gap = true;
          return "";
        }
        const cmd = gap ? "M" : "L";
        gap = false;
        return cmd + project(p).join(",");
      })
      .join("");
  };
  if (!row) return <p>Waiting for samples</p>;
  const readout =
    selected < 0
      ? "Response time / ms"
      : items[selected].name +
        " · " +
        (values[selected][j] === null
          ? "No response"
          : values[selected][j] + " ms");
  return (
    <figure
      className={"relief" + (large ? " expanded" : "")}
      data-renderer={fallback ? "svg" : "webgl2"}
    >
      <figcaption>
        <span>{readout}</span>
        <div className="viewTools">
          <span>{fallback ? "2D" : "3D"} / Drag to rotate</span>
          <button
            title="Reset view"
            onClick={() => {
              rotate(home);
              hold(null);
            }}
          >
            <ArrowCounterClockwise />
          </button>
          <button
            title={large ? "Collapse plot" : "Expand plot"}
            onClick={() => enlarge(!large)}
          >
            {large ? <ArrowsInSimple /> : <ArrowsOutSimple />}
          </button>
        </div>
      </figcaption>
      <div
        className="terrain"
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          drag.current = { x: e.clientX, y: e.clientY, angle, moved: false };
          (e.target as Element).setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (
            !e.buttons ||
            !(e.target as Element).hasPointerCapture(e.pointerId)
          )
            return;
          const d = drag.current,
            dx = e.clientX - d.x,
            dy = e.clientY - d.y;
          if (Math.hypot(dx, dy) < 4 && !d.moved) return;
          d.moved = true;
          rotate({
            yaw: clamp(d.angle.yaw - dx * 0.004, -0.88, 0.88),
            pitch: clamp(d.angle.pitch + dy * 0.004, 0.08, 0.94),
          });
        }}
        onPointerLeave={() => mark("")}
        onKeyDown={(e) => {
          const { yaw, pitch } = angle;
          if (!e.key.startsWith("Arrow")) return;
          e.preventDefault();
          rotate({
            yaw: clamp(
              yaw +
                (e.key === "ArrowLeft"
                  ? 0.08
                  : e.key === "ArrowRight"
                    ? -0.08
                    : 0),
              -0.88,
              0.88,
            ),
            pitch: clamp(
              pitch +
                (e.key === "ArrowUp"
                  ? 0.06
                  : e.key === "ArrowDown"
                    ? -0.06
                    : 0),
              0.08,
              0.94,
            ),
          });
        }}
      >
        <canvas ref={canvas} aria-hidden="true" hidden={fallback} />
        <svg
          viewBox={"0 0 " + W + " " + H}
          aria-label="Service latency. Use arrow keys to rotate and Enter to inspect the focused service."
        >
          <defs>
            {rows.slice(-10).map((r, i) => (
              <path key={i} className="profile" d={trace(r)} />
            ))}
          </defs>
          {fallback &&
            rows.map((r, k) => (
              <path
                key={k}
                d={trace(r)}
                fill="none"
                stroke="currentColor"
                opacity=".52"
              />
            ))}
          <path d={trace(row)} stroke="var(--bg)" strokeWidth="6" fill="none" />
          <path
            d={trace(row)}
            stroke="var(--accent)"
            strokeWidth="2.7"
            fill="none"
          />
          {row.knots.map((p, i) => {
            const [x, y] = project(p),
              name = items[i].name;
            return (
              <g
                key={name}
                role="button"
                tabIndex={0}
                aria-label={name + " details"}
                onPointerEnter={(e) => {
                  if (!e.buttons) mark(name);
                }}
                onPointerMove={(e) => {
                  if (!e.buttons) mark(name);
                }}
                onFocus={() => mark(name)}
                onBlur={() => mark("")}
                onClick={() => {
                  if (!drag.current.moved) open(name);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    open(name);
                  }
                }}
              >
                <rect
                  x={x - 22}
                  y="0"
                  width="44"
                  height={H}
                  fill="transparent"
                />
                <path
                  d={"M" + x + " " + y + "V218"}
                  stroke={selected === i ? "var(--accent)" : "var(--muted)"}
                  strokeDasharray="2 4"
                />
                <circle
                  cx={x}
                  cy={y}
                  r={selected === i ? 8 : 4.5}
                  stroke="var(--bg)"
                  strokeWidth="1.6"
                  fill={
                    values[i][j] === null ? "var(--muted)" : "var(--accent)"
                  }
                />
                {selected === i && (
                  <text
                    x={x}
                    y={Math.max(14, y - 14)}
                    fontSize="14"
                    fontWeight="600"
                    textAnchor="middle"
                    stroke="var(--bg)"
                    strokeWidth="5"
                    paintOrder="stroke"
                    fill="currentColor"
                  >
                    {values[i][j] ?? "—"}
                  </text>
                )}
                <text
                  x={x}
                  y="234"
                  fontSize="13"
                  fill={selected === i ? "var(--accent)" : "currentColor"}
                  textAnchor="middle"
                >
                  {index(i)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <div className="scrub">
        <output title={new Date(row.t * 1000).toLocaleString()}>
          {new Date(row.t * 1000).toLocaleDateString(undefined, {
            day: "numeric",
            month: "short",
          })}{" "}
          · {fmt(row.t)}
        </output>
        <input
          type="range"
          aria-label="Inspect sample"
          aria-valuetext={new Date(row.t * 1000).toLocaleString()}
          min={0}
          max={rows.length - 1}
          disabled={rows.length < 2}
          value={j}
          onChange={(e) => {
            const k = +e.target.value;
            hold(k === rows.length - 1 ? null : rows[k].t);
          }}
        />
        <button
          className={pinned < 0 ? "following" : ""}
          onClick={() => hold(null)}
        >
          {pinned < 0 ? "Latest" : "Go live"} ↗
        </button>
      </div>
    </figure>
  );
}
export default memo(Relief);
