import { useEffect, useRef } from "react";
import { init, use } from "echarts/core";
import { LineChart } from "echarts/charts";
import { TooltipComponent, GridComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
use([LineChart, TooltipComponent, GridComponent, CanvasRenderer]);
export default function Chart({
  series,
}: {
  series: [number, number | null][];
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const chart = init(ref.current);
    chart.setOption({
      tooltip: { trigger: "axis", renderMode: "richText" },
      grid: { top: 12, left: 50, right: 30, bottom: 34 },
      xAxis: { type: "time" },
      yAxis: {
        type: "value",
        splitLine: { lineStyle: { color: "#80809033" } },
      },
      series: [
        {
          type: "line",
          name: "Response (ms)",
          data: series.map(([t, v]) => [t * 1000, v]),
          showSymbol: series.length < 10,
          color: "#ec552d",
          areaStyle: { opacity: 0.12 },
        },
      ],
    });
    const obs = new ResizeObserver(() => chart.resize());
    obs.observe(ref.current!);
    return () => {
      obs.disconnect();
      chart.dispose();
    };
  }, [series]);
  return <div ref={ref} style={{ height: 210 }} />;
}
