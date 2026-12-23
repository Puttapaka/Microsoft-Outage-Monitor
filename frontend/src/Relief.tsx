import { memo, useState, useMemo } from "react";
type Reading = {
  name: string;
  ms: number | null;
  series: [number, number | null][];
};
const x = (i: number) => 48 + i * 62;
function Relief({
  items,
  open,
}: {
  items: Reading[];
  open: (s: string) => void;
}) {
  const [focus, set] = useState<number | null>(null);
  const { paths, ys } = useMemo(() => {
    // Time runs from the back edge to the front. Only the marked vertices are measurements.
    const count = Math.min(32, ...items.map((i) => i.series.length));
    const samples = items.map((i) => i.series.slice(-count).map((v) => v[1]));
    const peak = Math.max(1, ...samples.flat().map((n) => n ?? 0));
    const y = (n: number | null) =>
      n === null ? 150 : 150 - 129 * Math.sqrt(n / peak);
    const paths = Array.from({ length: count }, (_, j) => {
      const depth = count === 1 ? 0 : 1 - j / (count - 1);
      const points = [150, ...samples.map((row) => y(row[j])), 150];
      let d = "M-14 150";
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1],
          b = points[i],
          prev = points[i - 2] ?? a,
          next = points[i + 1] ?? b;
        const slope = (u: number, v: number) =>
          u * v <= 0 ? 0 : (2 * u * v) / (u + v);
        if (samples[i - 1]?.[j] === null || samples[i - 2]?.[j] === null) {
          d += " M" + x(i - 1) + " " + b;
          continue;
        }
        d +=
          " C" +
          (x(i - 2) + 23) +
          " " +
          (a + slope(a - prev, b - a) / 3) +
          " " +
          (x(i - 1) - 23) +
          " " +
          (b - slope(b - a, next - b) / 3) +
          " " +
          x(i - 1) +
          " " +
          b;
      }
      return {
        d,
        transform:
          "translate(" +
          depth * 75 +
          " " +
          -depth * 61 +
          ") scale(1 " +
          (1 - depth * 0.45) +
          ") translate(0 " +
          (150 / (1 - depth * 0.45) - 150) +
          ")",
      };
    });
    return { paths, ys: items.map((i) => y(i.ms)) };
  }, [items]);
  return (
    <figure className="relief">
      <figcaption>
        <span>Response time / ms</span>
        <span>
          {focus === null
            ? "Latest / " + paths.length + " samples"
            : items[focus].name +
              " · " +
              (items[focus].ms === null
                ? "No response"
                : items[focus].ms + " ms")}
        </span>
      </figcaption>
      <svg
        viewBox="-18 -2 770 190"
        aria-label="Service response times, latest in orange. Select a numbered point to inspect a service."
      >
        <title>
          Each line connects the numbered services in one sample. Height uses a
          square-root scale. Select a point to inspect its service.
        </title>
        {paths.map(({ d, transform }, i) => (
          <path
            key={i}
            transform={transform}
            d={d}
            stroke={i === paths.length - 1 ? "var(--accent)" : "currentColor"}
            strokeWidth={i === paths.length - 1 ? 2.7 : 1.2}
            fill="var(--bg)"
            opacity={
              i === paths.length - 1 ? 1 : 0.62 + (0.38 * i) / paths.length
            }
          />
        ))}
        {items.map((s, i) => (
          <g
            key={s.name}
            tabIndex={0}
            role="button"
            aria-label={s.name + " details"}
            onFocus={() => set(i)}
            onBlur={() => set(null)}
            onMouseEnter={() => set(i)}
            onMouseLeave={() => set(null)}
            onClick={() => open(s.name)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                open(s.name);
              }
            }}
          >
            <rect
              x={x(i) - 31}
              y="0"
              width="62"
              height="185"
              fill="transparent"
            />
            <path
              stroke="var(--muted)"
              strokeDasharray="2 4"
              d={"M" + x(i) + " " + ys[i] + "V163"}
            />
            <circle
              cx={x(i)}
              cy={ys[i]}
              r={focus === i ? 7 : 4}
              fill={s.ms === null ? "var(--muted)" : "var(--accent)"}
              stroke="var(--bg)"
              strokeWidth="1.5"
            />
            <text
              x={x(i)}
              y="181"
              fontSize="13"
              fill={focus === i ? "var(--accent)" : "currentColor"}
              textAnchor="middle"
            >
              {String(i + 1).padStart(2, "0")}
            </text>
          </g>
        ))}
      </svg>
    </figure>
  );
}
export default memo(Relief);
