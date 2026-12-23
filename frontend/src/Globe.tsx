import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { feature } from "topojson-client";
import land from "world-atlas/land-110m.json";
export const places: Record<string, number[]> = {
  India: [77, 20],
  UAE: [55, 25],
  USA: [-95, 38],
  UK: [-2, 53],
  Germany: [10, 51],
  Singapore: [104, 1],
  Australia: [134, -25],
  Japan: [139, 36],
};
function world(active: string[], light: boolean, selected: string) {
  const c = document.createElement("canvas");
  c.width = 1440;
  c.height = 720;
  const g = c.getContext("2d")!;
  const path = new Path2D();
  const result = feature(land as any, land.objects.land as any) as any;
  const geometry = result.geometry || result.features[0].geometry;
  for (const polygon of geometry.type === "Polygon"
    ? [geometry.coordinates]
    : geometry.coordinates)
    for (const ring of polygon) {
      ring.forEach(([x, y]: number[], i: number) =>
        path[i ? "lineTo" : "moveTo"]((180 + x) * 4, (90 - y) * 4),
      );
      path.closePath();
    }
  g.fillStyle = light ? "#eeefe7" : "#21231f";
  g.fillRect(0, 0, 1440, 720);
  g.strokeStyle = light ? "#dadcd2" : "#41433c";
  for (let x = 0; x < 1440; x += 60) g.strokeRect(x, 0, 60, 720);
  for (let y = 0; y < 720; y += 60) g.strokeRect(0, y, 1440, 60);
  g.fillStyle = light ? "#50554e" : "#b2b7ae";
  g.save();
  g.clip(path, "evenodd");
  for (let y = 0; y < 720; y += 6)
    for (let x = 0; x < 1440; x += 6) {
      g.beginPath();
      g.arc(x, y, 2, 0, 7);
      g.fill();
    }
  g.restore();
  for (const [name, [lon, lat]] of Object.entries(places)) {
    const x = (180 + lon) * 4,
      y = (90 - lat) * 4;
    g.fillStyle = active.includes(name)
      ? "#00aa66"
      : light
        ? "#888d83"
        : "#858a84";
    g.shadowColor = g.fillStyle;
    g.shadowBlur = active.includes(name) ? 12 : 0;
    g.beginPath();
    g.arc(x, y, 8, 0, 7);
    g.fill();
    g.shadowBlur = 0;
    g.strokeStyle = name === selected ? "#ed491d" : g.fillStyle;
    g.lineWidth = name === selected ? 5 : 1;
    g.beginPath();
    g.arc(x, y, 15, 0, 7);
    g.stroke();
  }
  return c;
}
type PickPlace = (u: number, v: number, click: boolean) => void;
function Sphere({
  map,
  angle,
  pick,
}: {
  pick: PickPlace;
  map: HTMLCanvasElement;
  angle: { current: number };
}) {
  const mesh = useRef<THREE.Mesh>(null!);
  const texture = useMemo(() => {
    const t = new THREE.CanvasTexture(map);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, [map]);
  useEffect(() => () => texture.dispose(), [texture]);
  useFrame((_, dt) => {
    const delta = angle.current - mesh.current.rotation.y;
    mesh.current.rotation.y +=
      Math.atan2(Math.sin(delta), Math.cos(delta)) *
      (matchMedia("(prefers-reduced-motion: reduce)").matches
        ? 1
        : 1 - Math.exp(-dt * 9));
  });
  return (
    <group rotation={[0.45, 0, -0.2]}>
      <mesh
        ref={mesh}
        onPointerMove={(e) => {
          if (e.uv) pick(e.uv.x, 1 - e.uv.y, false);
        }}
        onClick={(e) => {
          if (e.uv && e.delta < 5) pick(e.uv.x, 1 - e.uv.y, true);
        }}
      >
        <sphereGeometry args={[1, 96, 64]} />
        <meshBasicMaterial map={texture} />
      </mesh>
    </group>
  );
}
export default function Globe({
  active,
  selected,
  light,
  open,
  stats,
}: {
  active: string[];
  selected: string;
  light: boolean;
  open: (n: string) => void;
  stats: Record<string, string>;
}) {
  const angle = useRef(-2.48);
  useEffect(() => {
    angle.current = -Math.PI / 2 - (places[selected][0] * Math.PI) / 180;
  }, [selected]);
  const [flat, set] = useState(
    () => !document.createElement("canvas").getContext("webgl2"),
  );
  const map = useMemo(
    () => world(active, light, selected),
    [active.join(), light, selected],
  );
  const [hint, hover] = useState("");
  const pick: PickPlace = (u, v, click) => {
    const distance = ([, [x, y]]: [string, number[]]) =>
      Math.hypot(360 * u - 180 - x, 90 - v * 180 - y);
    const nearest = Object.entries(places)
      .sort((a, b) => distance(a) - distance(b))
      .find(
        ([, [x, y]]) => Math.hypot(360 * u - 180 - x, 90 - v * 180 - y) < 8,
      )?.[0];
    hover(nearest || "");
    if (nearest && click) open(nearest);
  };
  const url = useMemo(() => (flat ? map.toDataURL() : ""), [map, flat]);
  return (
    <div className="globe" onPointerLeave={() => hover("")}>
      {hint && (
        <span className="hint">
          {hint} · {stats[hint] || "No current data"}
        </span>
      )}
      <button className="switch" onClick={() => set(!flat)}>
        {flat ? "3D" : "2D"}
      </button>
      {flat ? (
        <img
          src={url}
          onPointerMove={(e) => {
            const b = e.currentTarget.getBoundingClientRect();
            pick(
              (e.clientX - b.left) / b.width,
              (e.clientY - b.top) / b.height,
              false,
            );
          }}
          onClick={() => hint && open(hint)}
        />
      ) : (
        <div
          className="sphere"
          onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
          onPointerMove={(e) => {
            if (e.buttons) angle.current += e.movementX * 0.012;
          }}
        >
          <Canvas
            orthographic
            camera={{ position: [0, 0, 4], zoom: 1 }}
            onCreated={(s) => {
              s.camera.zoom = s.size.width / 2;
              s.camera.updateProjectionMatrix();
            }}
          >
            <Sphere pick={pick} map={map} angle={angle} />
          </Canvas>
        </div>
      )}
    </div>
  );
}
