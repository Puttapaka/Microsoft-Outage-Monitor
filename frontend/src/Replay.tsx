import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import Deck from "./Deck";
type Frame = {
  t: number;
  samples: Record<string, { state: string; ms: number | null; detail: string }>;
};
export default function Replay({
  incident,
  names,
}: {
  incident: { id: number; name: string; start: number; end: number };
  names: string[];
}) {
  const [index, seek] = useState(0);
  const [playing, play] = useState(false);
  const [service, select] = useState(incident.name);
  const [hover, mark] = useState("");
  const { data, isError } = useQuery<Frame[]>({
    queryKey: ["replay", incident.id, incident.end],
    queryFn: async () => {
      const res = await fetch("/api/incidents/" + incident.id + "/checks");
      if (!res.ok) throw Error();
      return res.json();
    },
    refetchOnWindowFocus: false,
  });
  useEffect(() => {
    if (!playing || !data) return;
    if (index >= data.length - 1) {
      play(false);
      return;
    }
    const timer = setTimeout(() => seek(index + 1), 1150);
    return () => clearTimeout(timer);
  }, [index, playing, data]);
  if (!data)
    return (
      <p>{isError ? "Unable to load recorded checks." : "Loading checks…"}</p>
    );
  if (!data.length) return <p>These checks are outside the 30-day history.</p>;
  const frame = data[Math.min(index, data.length - 1)],
    point = frame.samples[hover || service];
  const ports = names.map((name) => {
    const r = frame.samples[name];
    return {
      name,
      state: r?.state ?? "Unknown",
      reading: r?.ms == null ? "—" : r.ms + " ms",
    };
  });
  return (
    <>
      <p>
        Recorded local checks · {incident.name} ·{" "}
        {incident.end ? "Closed" : "Open at recording"}
      </p>
      <div className="replayStage">
        <Deck
          highlight={hover || service}
          ports={ports}
          mark={mark}
          open={select}
          round={frame.t}
          checking={false}
          compact={false}
        />
        <div role="status">
          {hover || service} · {point?.state || "Unknown"} ·{" "}
          {point?.detail || "No sample"}{" "}
          {point?.ms != null ? " · " + point.ms + " ms" : ""}
        </div>
      </div>
      <div className="transport">
        <button
          className="primary"
          disabled={data.length < 2}
          onClick={() => {
            if (index === data.length - 1) seek(0);
            play(!playing);
          }}
        >
          {playing ? "Pause" : "Play"}
        </button>
        <input
          aria-label="Recorded check"
          type="range"
          min="0"
          max={data.length - 1}
          value={index}
          onChange={(e) => {
            play(false);
            seek(+e.target.value);
          }}
        />
        <output>
          {index + 1} / {data.length}
        </output>
      </div>
      <p>
        {new Date(frame.t * 1000).toLocaleString()} ·{" "}
        {frame.t < incident.start
          ? "Before confirmation"
          : incident.end && frame.t >= incident.end
            ? "After closure"
            : "Incident open"}
      </p>
      <small>
        Select a service to follow its recorded checks. Long incidents are
        sampled.
      </small>
    </>
  );
}
