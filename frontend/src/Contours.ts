import * as T from "three";

// A single wire drawing. Each service owns a pair of strokes. On the regions
// screen they wrap around a sphere as circles of latitude and longitude.
const segments = 44;
export function contours(scene: T.Scene) {
  const geometry = new T.BufferGeometry();
  const positions = new T.BufferAttribute(
    new Float32Array(20 * (segments + 1) * 3),
    3,
  );
  geometry.setAttribute("position", positions);
  const indices: number[] = [];
  for (let j = 0; j < 20; j++)
    for (let k = 0; k < segments; k++) {
      const a = j * (segments + 1) + k;
      indices.push(a, a + 1);
    }
  geometry.setIndex(indices);
  const material = new T.LineBasicMaterial({
    color: 0x9caea7,
    transparent: true,
    opacity: 0.75,
  });
  const lines = new T.LineSegments(geometry, material);
  lines.frustumCulled = false;
  scene.add(lines);
  return {
    draw(a: number, r: number, t: number, levels: number[], events: number[]) {
      const total = a + r + t;
      lines.visible = total > 0.001;
      if (!lines.visible) return;
      material.opacity = 0.68 * Math.min(1, total * 3);
      for (let i = 0; i < 10; i++) {
        const cx = (i - 4.5) * 98;
        for (let stroke = 0; stroke < 2; stroke++) {
          const lat = ((i - 4.5) * Math.PI) / 11;
          const lon = (i * Math.PI) / 10;
          for (let k = 0; k <= segments; k++) {
            const u = k / segments,
              theta = u * Math.PI * 2;
            const x = stroke
              ? Math.cos(theta) * Math.cos(lon)
              : Math.cos(theta) * Math.cos(lat);
            const y = stroke ? Math.sin(theta) : Math.sin(lat);
            const z = stroke
              ? Math.cos(theta) * Math.sin(lon)
              : Math.sin(theta) * Math.cos(lat);
            const globeX = 89 * (x * 0.94 + y * 0.34);
            const globeY = 89 * (y * 0.92 - x * 0.33 + z * 0.21);
            // The rails under each key become a latency stem or an incident tick.
            const ax = stroke ? cx + (u - 0.5) * 88 : cx;
            const ay = stroke ? -98 : -98 + u * (24 + levels[i] * 103);
            const tx = stroke ? cx + (u - 0.5) * 98 : cx;
            const ty = stroke
              ? -62
              : -62 + (u - 0.5) * (12 + Math.min(events[i], 5) * 9);
            const px = a * ax + r * globeX + t * tx;
            const py = a * ay + r * globeY + t * ty;
            // Project into the same orthographic plane as the key bed.
            positions.setXYZ(
              (2 * i + stroke) * (segments + 1) + k,
              px,
              py * 0.6 - 160,
              -py * 0.8 - 120,
            );
          }
        }
      }
      positions.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
