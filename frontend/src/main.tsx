import { createRoot } from "react-dom/client";
import {
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
  lazy,
  Suspense,
} from "react";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import {
  Bell,
  Gear as Settings,
  ArrowsClockwise as RefreshCw,
  CaretRight as ChevronRight,
  CornersOut as Maximize,
  CornersIn as Minimize,
  MagnifyingGlass as Search,
  X,
  Sun,
  Moon,
  Flask as FlaskConical,
  ArrowUpRight,
  ShieldCheck,
} from "@phosphor-icons/react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import * as Dialog from "@radix-ui/react-dialog";
import "@fontsource-variable/geist";
import "@fontsource/ibm-plex-mono/500.css";
import "./style.css";
const Replay = lazy(() => import("./Replay"));
const Deck = lazy(() => import("./Deck"));
const loadRelief = () => import("./Relief");
const Relief = lazy(loadRelief);
import { AppIcon } from "./Icons";
const loadGlobe = () => import("./Globe");
const Globe = lazy(loadGlobe);
const Chart = lazy(() => import("./Chart"));
const client = new QueryClient();
type Service = {
  name: string;
  state: string;
  ms: number | null;
  t: number;
  detail: string;
  url: string;
  series: [number, number | null][];
  uptime: number | null;
  heat: string[];
  avg: number | null;
  p95: number | null;
  p99: number | null;
};
type Config = {
  threshold: number;
  cooldown: number;
  quietStart: number;
  quietEnd: number;
  native: boolean;
  muted: string[];
};
type PublicSample = {
  id: string;
  t: number;
  readings: Record<
    string,
    { city: string; code: number | null; ms: number | null }
  >;
};
type Data = {
  items: Service[];
  simulation: Record<string, string>;
  settings: Config;
  tenant: string[] | null;
  lastReports?: Record<string, number>;
  regions: Record<string, Record<string, { code: number; ms: number }>>;
  incidents: {
    id: number;
    name: string;
    state: string;
    start: number;
    end: number;
    detail: string;
  }[];
};
const tabs = ["Overview", "Analytics", "Regions", "Incidents"];
const countries = [
  "India",
  "UAE",
  "USA",
  "UK",
  "Germany",
  "Singapore",
  "Australia",
  "Japan",
];
const date = (t: number) => new Date(t * 1000).toLocaleString();
const avg = (a: number[]) =>
  a.length ? Math.round(a.reduce((s, v) => s + v) / a.length) : null;
const ms = (v: number | null) => (v == null ? "—" : v + " ms");
const pct = (v: number | null) =>
  v == null ? "—" : Number(v.toFixed(3)) + "%";
function Spark({ item }: { item: Service }) {
  const vs = item.series.slice(-48).map((x) => x[1]);
  const max = Math.max(...vs.map((x) => x ?? 0), 1);
  return (
    <svg
      preserveAspectRatio="none"
      className={"spark " + item.state}
      viewBox="0 0 112 30"
    >
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
        d={vs
          .map((v, i) =>
            v == null
              ? ""
              : (!i || vs[i - 1] == null ? "M" : "L") +
                (109 -
                  ((vs.length - i - 1) * 107) / Math.max(1, vs.length - 1)) +
                " " +
                (27 - (v / max) * 23),
          )
          .join(" ")}
      />
      {vs.at(-1) != null && (
        <circle
          cx="109"
          cy={27 - (vs.at(-1)! / max) * 23}
          r="2.5"
          fill="currentColor"
        />
      )}
    </svg>
  );
}
function warmPage(name: string) {
  if (name === "Analytics") void loadRelief();
  if (name === "Regions") void loadGlobe();
}
const glide = { duration: 0.32, ease: [0.22, 1, 0.36, 1] as const };
// The outgoing surface contracts toward the shared boundary and the
// incoming surface opens from it. Keep the live console outside this mask.
const closed = (step: number) =>
  step > 0
    ? "inset(0% 0% 0% 100% round 120px)"
    : "inset(0% 100% 0% 0% round 120px)";
const panels = {
  enter: (step: number) => ({
    clipPath: closed(step),
    scale: 0.976,
    opacity: 1,
  }),
  visible: {
    clipPath: "inset(0% 0% 0% 0% round 0px)",
    scale: 1,
    opacity: 1,
    transition: { duration: 0.46, ease: [0.58, 0, 0.21, 1] as const },
  },
  leave: (step: number) => ({
    clipPath: closed(-step),
    scale: 0.976,
    opacity: 0.35,
    transition: { duration: 0.42, ease: [0.58, 0, 0.21, 1] as const },
  }),
};
function App() {
  const reduced = useReducedMotion();
  const [step, direction] = useState(1);
  const [away, setAway] = useState(false);
  useEffect(() => {
    const watch = () =>
      setAway(
        window.scrollY >
          (document.querySelector(".console")?.getBoundingClientRect().height ??
            0) +
            100,
      );
    window.addEventListener("scroll", watch, { passive: true });
    return () => window.removeEventListener("scroll", watch);
  }, []);
  const [review, inspect] = useState(0);
  const [highlight, mark] = useState("");
  const summary = useRef<HTMLDivElement>(null);
  const fromHeight = useRef<number | null>(null);
  const [page, go] = useState("Overview"),
    [modal, show] = useState(""),
    [hours, range] = useState(24),
    [q, search] = useState(""),
    [region, select] = useState("India");
  useLayoutEffect(() => {
    const el = summary.current;
    const previous = fromHeight.current;
    fromHeight.current = null;
    if (!el || !previous || reduced) return;
    const height = el.offsetHeight;
    if (previous === height) return;
    const animation = el.animate(
      [{ height: previous + "px" }, { height: height + "px" }],
      { duration: 470, easing: "cubic-bezier(.22,1,.36,1)" },
    );
    return () => animation.cancel();
  }, [page, reduced]);
  const [light, theme] = useState(localStorage.theme !== "dark"),
    [wide, expand] = useState(false),
    [busy, spin] = useState(false),
    [error, warn] = useState("");
  const [browser, toggle] = useState(localStorage.alerts === "yes"),
    [now, tick] = useState(Date.now() / 1000);
  const [target, chooseTarget] = useState("Teams");
  const network = useQuery<PublicSample>({
    queryKey: ["regional", target],
    enabled: page === "Regions",
    queryFn: async () => {
      const r = await fetch(
        "/api/regional?service=" + encodeURIComponent(target),
        { method: "POST", headers: { "X-Sentinel": "1" } },
      );
      if (!r.ok)
        throw Error(
          r.status === 403
            ? "Public probes disabled"
            : "Probe request unavailable. Retrying automatically.",
        );
      return r.json();
    },
    staleTime: 10000,
    refetchInterval: 15000,
    retry: false,
  });
  const {
    data: d,
    isError,
    refetch,
  } = useQuery<Data>({
    queryKey: ["status", hours],
    placeholderData: (previous) => previous,
    queryFn: async () => {
      const r = await fetch("/api/status?hours=" + hours);
      if (!r.ok) throw Error();
      return r.json();
    },
    refetchInterval: 30000,
    retry: 1,
  });
  useEffect(() => {
    const events = new EventSource("/api/events");
    events.onmessage = () => client.invalidateQueries({ queryKey: ["status"] });
    const timer = setInterval(() => tick(Date.now() / 1000), 1000);
    const full = () => expand(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", full);
    return () => {
      events.close();
      clearInterval(timer);
      document.removeEventListener("fullscreenchange", full);
    };
  }, []);
  const [cycle, transition] = useState({ key: "", time: 0, ended: "" });
  const simulation = Object.keys(d?.simulation || {})[0] || "";
  useEffect(() => {
    if (d)
      transition((prev) =>
        prev.key === simulation
          ? prev
          : { key: simulation, time: Date.now() / 1000, ended: prev.key },
      );
  }, [simulation, !!d]);
  useEffect(() => {
    if (!d) return;
    const s = d.settings,
      h = new Date().getHours(),
      a = s.quietStart,
      b = s.quietEnd;
    const quiet = a <= b ? h >= a && h < b : h >= a || h < b;
    for (const i of d.incidents.slice().reverse()) {
      const key = "alert" + i.id,
        value = String(i.end || i.start);
      if (
        browser &&
        "Notification" in window &&
        Notification.permission === "granted" &&
        !quiet &&
        !s.muted.includes(i.name) &&
        localStorage[key] !== value &&
        Date.now() / 1000 - Number(value) < 90 &&
        (i.end ||
          Date.now() - Number(localStorage["last" + i.name] || 0) >
            s.cooldown * 60000)
      ) {
        new Notification(i.name, {
          body: i.end ? "Recovered" : i.state + " · " + i.detail,
        });
        localStorage["last" + i.name] = Date.now();
      }
      localStorage[key] = value;
    }
  }, [d, browser]);
  async function post(path: string, body?: Config) {
    spin(true);
    warn("");
    try {
      const r = await fetch("/api/" + path, {
        method: "POST",
        headers: { "X-Sentinel": "1", "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!r.ok) throw Error();
      await refetch();
      show("");
    } catch {
      warn("Update failed. Check the server connection and try again.");
    } finally {
      spin(false);
    }
  }
  if (!d)
    return (
      <main>
        {isError ? "Monitor unavailable. Retrying…" : "Connecting to Sentinel…"}
      </main>
    );
  const items = d.items,
    sim = Object.keys(d.simulation)[0],
    last = items[0].t,
    stale = isError || !last || now - last > 150;
  const state = (i: Service) =>
    !stale && ["Down", "Slow"].includes(i.state)
      ? i.state
      : d.simulation[i.name] || (stale ? "Unknown" : i.state);
  const up = items.filter((i) => state(i) === "Up").length,
    issues = items.filter((i) => ["Slow", "Down"].includes(state(i))),
    unknown = items.length - up - issues.length;
  const active = d.incidents.filter((i) => !i.end),
    recent = d.incidents.filter((i) => i.start > now - hours * 3600),
    resolved = recent.filter((i) => i.end);
  const selected = items.find((i) => i.name === modal);
  const latency = avg(items.flatMap((i) => (i.ms == null ? [] : [i.ms])));
  const uptime = items.flatMap((i) => (i.uptime == null ? [] : [i.uptime]));
  const badge = (v: string) => (
    <span className={"badge " + v}>
      <i />
      {
        (
          {
            Up: "Operational",
            Down: "Unreachable",
            Slow: "Degraded",
            Unknown: "Unknown",
          } as Record<string, string>
        )[v]
      }
    </span>
  );
  const nav = (name: string) => {
    if (page !== name) {
      fromHeight.current =
        summary.current?.getBoundingClientRect().height ?? null;
      direction(tabs.indexOf(name) > tabs.indexOf(page) ? 1 : -1);
      window.scrollTo(0, 0);
    }
    mark("");
    go(name);
    search("");
    show("");
  };
  const period = (
    <select
      aria-label="Time range"
      value={hours}
      onChange={(e) => range(+e.target.value)}
    >
      {[1, 24, 168, 720].map((h, i) => (
        <option value={h} key={h}>
          {["Last hour", "Last 24 hours", "Last 7 days", "Last 30 days"][i]}
        </option>
      ))}
    </select>
  );
  const playback = d.incidents.find((i) => i.id === review);
  const incidentList = (list: Data["incidents"]) =>
    list.length ? (
      list.map((i) => (
        <div className="incident" key={i.id}>
          <div className="flex items-center gap-2">
            <AppIcon name={i.name} />
            <button
              onPointerEnter={() => mark(i.name)}
              onPointerLeave={() => mark("")}
              onClick={() => show(i.name)}
            >
              <b>{i.name}</b> <ArrowUpRight />
            </button>
            {badge(i.state)}
            <button
              className="replayLink"
              onClick={() => {
                inspect(i.id);
                show("Incident replay");
              }}
            >
              Replay checks
            </button>
          </div>
          <p>
            {date(i.start)} · {i.detail}
          </p>
          {i.end ? "Resolved " + date(i.end) : "Ongoing"} ·{" "}
          {Math.floor(((i.end || now) - i.start) / 60)} min
        </div>
      ))
    ) : (
      <div className="empty">
        <ShieldCheck />
        No incidents recorded
      </div>
    );
  const reports = d.lastReports || {};
  const fresh = Object.fromEntries(
    Object.entries(d.regions).filter(
      ([name]) => !isError && (!reports[name] || now - reports[name] < 150),
    ),
  );
  const reported = Object.keys(fresh);
  const result = fresh[region];
  const sample = network.data;
  const age = sample ? Math.max(0, Math.floor(now - sample.t)) : 0;
  const expired = age >= 180;
  const readings = sample && !expired ? sample.readings : {};
  const places = Object.keys(readings);
  const local = items.find((i) => i.name === target)!;
  const point = readings[region];
  const peak = Math.max(1, ...Object.values(readings).map((v) => v.ms ?? 0));
  const reach = (code: number | null) =>
    !code
      ? "No response"
      : code >= 500
        ? "Server error"
        : code >= 400
          ? "Inconclusive"
          : "Reachable";
  const good = places.filter((n) => reach(readings[n].code) === "Reachable");
  const globe = (
    <section className="card world">
      <div className="heading">
        <h2>{target}</h2>
        <small>
          {places.length
            ? good.length + " / " + places.length + " reachable"
            : network.isLoading
              ? "Measuring…"
              : "Awaiting results"}
        </small>{" "}
      </div>
      <Suspense fallback={<div className="globe" aria-label="Loading globe" />}>
        <Globe
          active={good}
          selected={region}
          light={light}
          open={(n) => {
            select(n);
            nav("Regions");
          }}
          stats={Object.fromEntries(
            places.map((name) => [
              name,
              readings[name].city +
                " · " +
                (readings[name].ms == null
                  ? reach(readings[name].code)
                  : ms(readings[name].ms)),
            ]),
          )}
        />
      </Suspense>
      <div className="sampleDetail">
        <div>
          <small>{point?.city || region}</small>
          <strong>{ms(point?.ms ?? null)}</strong>
          <span>
            {point
              ? reach(point.code) + (point.code ? " · HTTP " + point.code : "")
              : "Awaiting probe"}
          </span>
        </div>
        <div>
          <small>This device</small>
          <strong>{ms(stale ? null : local.ms)}</strong>
          <span>{stale ? "Waiting" : local.detail}</span>
        </div>
      </div>
      <p className="sampleNote">
        One public HTTPS check per country. Cities may change between rounds.
        These checks measure public endpoints, not signed-in sessions.
      </p>
    </section>
  );
  const metrics = [
    ["Operational", up + "/" + items.length],
    ["Avg. response", stale ? "—" : ms(latency)],
    [
      "Uptime · " + (hours >= 168 ? hours / 24 + "d" : hours + "h"),
      pct(
        uptime.length ? uptime.reduce((s, x) => s + x) / uptime.length : null,
      ),
    ],
    ["Open incidents", active.length],
  ];
  const config = d.settings;
  const realIssues = items.filter(
    (i) => !stale && (i.state === "Down" || i.state === "Slow"),
  );
  const affected = items
    .filter((i) => issues.includes(i) || active.some((a) => a.name === i.name))
    .sort((a, b) => Number(state(b) === "Down") - Number(state(a) === "Down"));
  const lead =
    affected.find((i) => realIssues.includes(i)) ||
    affected.find((i) => i.name === sim) ||
    affected[0];
  const event = active.find((a) => a.name === lead?.name);
  const preview = !!sim && lead?.name === sim && !realIssues.includes(lead);
  const incidentStart = preview ? cycle.time : event?.start;
  const elapsed = incidentStart
    ? Math.max(0, Math.floor(now - incidentStart))
    : 0;
  const recovered = d.incidents.find(
    (a) =>
      a.end &&
      now - a.end < 90 &&
      items.find((i) => i.name === a.name)?.state === "Up",
  );
  const afterDemo = !sim && cycle.ended && now - cycle.time < 20;
  const mode = lead
    ? state(lead) === "Slow"
      ? "slow"
      : state(lead) === "Down"
        ? "down"
        : "pending"
    : unknown
      ? "pending"
      : afterDemo || recovered
        ? "restored"
        : "normal";
  const ports = items.map((i) => ({
    name: i.name,
    latency: stale ? 0 : (i.ms ?? 0),
    events: recent.filter((e) => e.name === i.name).length,
    state: state(i),
    reading: stale ? "—" : ms(i.ms),
  }));
  const publicMode = page === "Regions" && !lead && !result;
  const projected =
    page === "Regions" && result && !lead
      ? items.map((i) => {
          const v = result[i.name];
          return {
            name: i.name,
            state:
              !v || !v.code || v.code >= 500
                ? "Down"
                : v.code >= 400
                  ? "Unknown"
                  : v.ms > config.threshold
                    ? "Slow"
                    : "Up",
            reading: v?.code ? ms(v.ms) : "—",
          };
        })
      : ports;
  const remoteMode = ports !== projected;
  const remoteUp = projected.filter((p) => p.state === "Up").length;
  const hovered = projected.find((p) => p.name === highlight);
  const description = lead
    ? preview
      ? "Simulation"
      : event
        ? "Open incident"
        : "First failure"
    : "Local probe";
  const liveTitle = lead
    ? lead.name +
      (mode === "pending"
        ? " · awaiting checks"
        : mode === "slow"
          ? " is slow"
          : " unreachable")
    : unknown
      ? "Health unconfirmed"
      : afterDemo
        ? "Simulation ended"
        : recovered
          ? recovered.name + " restored"
          : "All systems operational";

  return (
    <div className={(light ? "light " : "") + (wide ? "wide" : "")}>
      <header className={mode}>
        <div className="wrap flex items-center justify-between">
          <button className="brand" onClick={() => nav("Overview")}>
            <svg width="38" height="34" viewBox="0 0 38 34" aria-hidden="true">
              {[0, 1, 2, 3].map((j) => (
                <path
                  key={j}
                  fill="currentColor"
                  d={"M" + j * 8 + " 31l10 -28h6l-10 28z"}
                />
              ))}
            </svg>
            Outage Sentinel
          </button>
          <nav aria-label="Dashboard">
            {tabs.map((name) => {
              return (
                <button
                  key={name}
                  aria-current={page === name ? "page" : undefined}
                  onPointerEnter={() => warmPage(name)}
                  onFocus={() => warmPage(name)}
                  className={page === name ? "chosen" : ""}
                  onClick={() => nav(name)}
                >
                  {name}
                  {page === name && (
                    <motion.span
                      className="activeRule"
                      layoutId={reduced ? undefined : "active-page"}
                      transition={glide}
                    />
                  )}
                  {name === "Incidents" && active.length > 0 && (
                    <sup>{active.length}</sup>
                  )}
                </button>
              );
            })}
          </nav>
          <div className="tools">
            <button
              title="Theme"
              onClick={() => {
                localStorage.theme = light ? "dark" : "light";
                theme(!light);
              }}
            >
              {light ? <Moon /> : <Sun />}
            </button>
            <button title="Notifications" onClick={() => show("Notifications")}>
              <Bell />
              {active.length > 0 && <i />}
            </button>
            <button title="Settings" onClick={() => show("Settings")}>
              <Settings />
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        {isError && (
          <div className="warning">
            Server disconnected · Showing saved data
          </div>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="title">
          <motion.h1
            aria-live="polite"
            key={page}
            initial={reduced ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={glide}
          >
            {page === "Overview" ? "Microsoft 365" : page}
          </motion.h1>
          <div className="tools">
            {page !== "Regions" && (
              <span className={"live " + (stale ? "Unknown" : "Up")}>
                <i />
                {stale ? "Waiting" : "Live"}
              </span>
            )}
            {page !== "Regions" ? (
              period
            ) : (
              <span className="scope">Public probes</span>
            )}
            {!sim && (
              <button
                className="box drill"
                title="Simulate outage"
                onClick={() => show("Simulation")}
              >
                <FlaskConical />
                Simulate
              </button>
            )}
            <button
              title="Command center"
              className="box"
              onClick={() => {
                if (wide) {
                  expand(false);
                  if (document.fullscreenElement) document.exitFullscreen();
                } else {
                  nav("Overview");
                  expand(true);
                  document.documentElement
                    .requestFullscreen?.()
                    .catch(() => {});
                }
              }}
            >
              {wide ? <Minimize /> : <Maximize />}
            </button>
            <button
              className="primary"
              disabled={busy}
              onClick={() => post("check")}
            >
              <RefreshCw className={busy ? "animate-spin" : ""} />
              {busy ? "Checking" : "Check now"}
            </button>
          </div>
        </div>
        <section
          className={"console " + mode + (page !== "Overview" ? " short" : "")}
          aria-label="Local service console"
        >
          <motion.div
            ref={summary}
            className="summary"
            key={page === "Overview" ? "full" : "compact"}
            initial={reduced ? false : { opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            transition={glide}
          >
            <div className="instrument">
              <i />
              {remoteMode ? region + " probe" : description}
              {incidentStart && (
                <time>
                  {Math.floor(elapsed / 60)}m {elapsed % 60}s
                </time>
              )}
            </div>
            <h2 aria-live="polite">
              {remoteMode
                ? remoteUp + " of " + items.length + " operational"
                : liveTitle}
              <span>.</span>
            </h2>
            {lead ? (
              <p>
                {preview
                  ? "Test only · Real checks continue"
                  : stale
                    ? "Check the monitor connection"
                    : lead.detail +
                      (event ? " · Local probe" : " · Awaiting confirmation")}
              </p>
            ) : (
              <p>
                {remoteMode
                  ? "Remote sample"
                  : last
                    ? "Checked " + Math.max(0, Math.floor(now - last)) + "s ago"
                    : "Waiting for first check"}{" "}
                · {remoteMode ? remoteUp : up} of {items.length} operational
              </p>
            )}
            {affected.length > 1 && (
              <div className="multiple">
                {affected.map((i) => (
                  <button key={i.name} onClick={() => show(i.name)}>
                    {i.name} ↗
                  </button>
                ))}
              </div>
            )}
            <div className="actions">
              {event && !preview && (
                <button
                  onClick={() => {
                    inspect(event.id);
                    show("Incident replay");
                  }}
                >
                  Replay checks
                </button>
              )}
              {lead ? (
                <>
                  <button onClick={() => show(lead.name)}>
                    Inspect {lead.name} <ArrowUpRight />
                  </button>
                  <button
                    onClick={() => {
                      chooseTarget(lead.name);
                      nav(page === "Regions" ? "Incidents" : "Regions");
                    }}
                  >
                    {page === "Regions" ? "View incidents" : "Check coverage"}
                  </button>
                </>
              ) : (
                <button
                  onClick={() =>
                    nav(page === "Analytics" ? "Overview" : "Analytics")
                  }
                >
                  {page === "Analytics" ? "Overview" : "Explore latency"}{" "}
                  <ArrowUpRight />
                </button>
              )}
            </div>
          </motion.div>
          <div className="rig">
            <Suspense fallback={<p>Connecting services…</p>}>
              <Deck
                page={page}
                ports={projected}
                round={last}
                checking={busy}
                compact={page !== "Overview"}
                highlight={highlight || (publicMode ? target : "")}
                mark={mark}
                open={publicMode ? chooseTarget : show}
              />
            </Suspense>
            <div className="legend">
              {hovered ? (
                <span>
                  {hovered.name} · {hovered.state} ·{" "}
                  {sim === hovered.name
                    ? "Simulation"
                    : page === "Incidents"
                      ? recent.filter((i) => i.name === hovered.name).length +
                        " in range"
                      : hovered.reading}
                </span>
              ) : (
                <span>
                  {publicMode
                    ? "Select a service to measure"
                    : busy
                      ? "Checking endpoints…"
                      : "Select a service to inspect"}
                </span>
              )}
              <span>
                {publicMode
                  ? target + " / 8 locations"
                  : ports === projected
                    ? page === "Analytics"
                      ? "Height · latency"
                      : page === "Incidents"
                        ? "Ticks · incidents"
                        : "Local HTTP"
                    : region + " probe"}
              </span>
            </div>
          </div>
          {sim && (
            <div className="warning">
              <span>
                Simulation · {sim} {d.simulation[sim]} · {realIssues.length}{" "}
                real issues
              </span>
              <button onClick={() => post("simulate")}>End simulation</button>
            </div>
          )}
        </section>
        {away && (lead || mode === "restored") && (
          <button
            className={"returnToEvent " + mode}
            onClick={() => window.scrollTo(0, 0)}
          >
            {preview ? "Simulation · " : ""}
            {liveTitle} ↑
          </button>
        )}
        <div className="pageWindow">
          <AnimatePresence mode="popLayout" initial={false} custom={step}>
            <motion.div
              key={page}
              className="pagePanel"
              custom={step}
              variants={
                reduced
                  ? {
                      visible: { opacity: 1, x: 0 },
                      leave: { opacity: 0, transition: { duration: 0 } },
                    }
                  : panels
              }
              initial={reduced ? false : "enter"}
              animate="visible"
              exit="leave"
              aria-label={page}
              role="region"
            >
              {page === "Overview" && (
                <>
                  <div className="metrics">
                    {metrics.map(([k, v]) => (
                      <div key={k}>
                        <small>{k}</small>
                        <strong>{v}</strong>
                      </div>
                    ))}
                  </div>
                  <div className="layout">
                    <section className="card services">
                      <div className="heading">
                        <h2>Service index</h2>
                        <label className="search">
                          <Search />
                          <input
                            placeholder="Search services"
                            value={q}
                            onChange={(e) => search(e.target.value)}
                          />
                        </label>
                      </div>
                      <div className="line labels">
                        <span>№</span>
                        <span>Service</span>
                        <span>Status</span>
                        <span>
                          Availability /{" "}
                          {hours >= 168 ? hours / 24 + "d" : hours + "h"}
                        </span>
                        <span>Latency</span>
                        <span>Uptime</span>
                        <span>Response trend</span>
                      </div>
                      {items
                        .filter((i) =>
                          i.name.toLowerCase().includes(q.toLowerCase()),
                        )
                        .sort(
                          (a, b) =>
                            Number(issues.includes(b)) -
                            Number(issues.includes(a)),
                        )
                        .map((i) => (
                          <button
                            key={i.name}
                            className={
                              issues.includes(i) ? "line failed" : "line"
                            }
                            data-highlight={highlight === i.name}
                            onPointerEnter={() => mark(i.name)}
                            onPointerLeave={() => mark("")}
                            onFocus={() => mark(i.name)}
                            onBlur={() => mark("")}
                            onClick={() => show(i.name)}
                          >
                            <small>
                              {String(items.indexOf(i) + 1).padStart(2, "0")}
                            </small>
                            <b>
                              <AppIcon name={i.name} />
                              {i.name}
                            </b>
                            {badge(state(i))}
                            <span className="strip">
                              {i.heat.map((v, j) => (
                                <span
                                  key={j}
                                  className={v || "blank"}
                                  title={
                                    date(now - hours * 3600 + j * hours * 75) +
                                    " · " +
                                    (v || "No samples")
                                  }
                                />
                              ))}
                            </span>
                            <span>{stale ? "—" : ms(i.ms)}</span>
                            <span>{pct(i.uptime)}</span>
                            <Spark item={i} />
                            <ChevronRight />
                          </button>
                        ))}
                      {!items.some((i) =>
                        i.name.toLowerCase().includes(q.toLowerCase()),
                      ) && <p className="empty">No matching services</p>}
                    </section>
                    <aside>
                      <section className="card">
                        <div className="heading">
                          <h2>Recent incidents</h2>
                          <button onClick={() => nav("Incidents")}>
                            View all <ChevronRight />
                          </button>
                        </div>
                        {incidentList(d.incidents.slice(0, 2))}
                      </section>
                      <button
                        className="box w-full"
                        onClick={() => show("Simulation")}
                      >
                        <FlaskConical />
                        Simulate outage
                      </button>
                    </aside>
                  </div>
                </>
              )}
              {page === "Regions" && (
                <div className="layout regions">
                  {globe}
                  <section className="card pad">
                    <div className="regionalControls">
                      <h2>Regional response</h2>
                      <select
                        aria-label="Regional service"
                        value={target}
                        onChange={(e) => chooseTarget(e.target.value)}
                      >
                        {items.map((i) => (
                          <option key={i.name}>{i.name}</option>
                        ))}
                      </select>
                    </div>
                    <div className="sampleMeta" role="status">
                      {sample ? (
                        <a
                          href={
                            "https://api.globalping.io/v1/measurements/" +
                            encodeURIComponent(sample.id)
                          }
                          target="_blank"
                          rel="noreferrer"
                        >
                          Globalping <ArrowUpRight />
                        </a>
                      ) : (
                        <span>Globalping</span>
                      )}
                      <span>
                        {network.isError
                          ? network.error.message
                          : expired
                            ? "Sample expired"
                            : !sample
                              ? "Measuring 8 locations…"
                              : age +
                                "s ago · " +
                                (age >= 135 ? "Refreshing…" : "135s interval")}
                      </span>
                    </div>
                    <div className="countries">
                      {countries.map((n) => {
                        const v = readings[n];
                        return (
                          <button
                            key={n}
                            aria-pressed={region === n}
                            onClick={() => select(n)}
                          >
                            <span>
                              <b>{n}</b>
                              <small>
                                {v?.city ||
                                  (network.isLoading
                                    ? "Checking…"
                                    : "Unavailable")}
                              </small>
                            </span>
                            <span className="meter" aria-hidden="true">
                              <span
                                style={{
                                  width: ((v?.ms ?? 0) / peak) * 100 + "%",
                                }}
                              />
                            </span>
                            <span
                              className={
                                v
                                  ? v.code && v.code < 400
                                    ? "Up"
                                    : v.code && v.code < 500
                                      ? "Slow"
                                      : "Down"
                                  : "Unknown"
                              }
                            >
                              {v ? ms(v.ms) : "—"}
                              <small>
                                {v
                                  ? v.code
                                    ? "HTTP " + v.code
                                    : "No response"
                                  : ""}
                              </small>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    <details open={!!result || undefined}>
                      <summary>
                        Private agents · {reported.length} reporting
                      </summary>
                      {result ? (
                        <>
                          <p>
                            {region} ·{" "}
                            {reports[region]
                              ? date(reports[region])
                              : "Reporting"}
                          </p>
                          {items.map((i) => {
                            const v = result[i.name];
                            return (
                              <button
                                key={i.name}
                                className="compare"
                                onPointerEnter={() => mark(i.name)}
                                onPointerLeave={() => mark("")}
                                onClick={() => show(i.name)}
                              >
                                <b>{i.name}</b>
                                <span>Local {stale ? "—" : ms(i.ms)}</span>
                                <span>
                                  {v?.code
                                    ? "HTTP " + v.code + " · " + ms(v.ms)
                                    : "No response"}
                                </span>
                              </button>
                            );
                          })}
                        </>
                      ) : (
                        <p>
                          {region in reports
                            ? "Last report " +
                              date(reports[region]) +
                              ". No current measurements."
                            : "No private agent in " +
                              region +
                              ". Public checks run independently."}
                        </p>
                      )}
                      <p>
                        To monitor all ten services from a fixed location,
                        follow the agent instructions in the README.
                      </p>
                    </details>
                    <h2>Microsoft tenant health</h2>
                    {d.tenant?.map((t) => <p key={t}>{t}</p>) || (
                      <p>
                        Connect Microsoft Graph in .env to see official service
                        status.
                      </p>
                    )}
                  </section>
                </div>
              )}
              {page === "Incidents" && (
                <section className="card">
                  <div className="heading">
                    <h2>
                      {active.length} open · {recent.length} started in range
                    </h2>
                    <a href="/api/incidents.csv">Export CSV ↓</a>
                  </div>
                  {sim && (
                    <p className="eventNote">
                      The {sim} simulation is excluded from incident history.
                    </p>
                  )}
                  {incidentList([...active, ...recent.filter((i) => i.end)])}
                </section>
              )}
              {page === "Analytics" && (
                <section className="card pad">
                  <h2>Response history</h2>
                  <div className="history">
                    {" "}
                    {stale ? (
                      <p className="pending">
                        Waiting for fresh response times
                      </p>
                    ) : (
                      <Suspense
                        fallback={
                          <p className="pending">Drawing response history…</p>
                        }
                      >
                        <Relief
                          items={items}
                          open={show}
                          light={light}
                          highlight={highlight}
                          mark={mark}
                        />
                      </Suspense>
                    )}
                  </div>
                  <h2>Availability & response time</h2>
                  <p>
                    Mean recovery time ·{" "}
                    {resolved.length
                      ? avg(resolved.map((i) => (i.end - i.start) / 60)) +
                        " min"
                      : "No resolved incidents"}
                    　 /　48 intervals, oldest first. Gray indicates missing or
                    unknown data.
                  </p>
                  {items.map((i) => (
                    <button
                      key={i.name}
                      onPointerEnter={() => mark(i.name)}
                      onPointerLeave={() => mark("")}
                      onFocus={() => mark(i.name)}
                      onBlur={() => mark("")}
                      data-highlight={highlight === i.name}
                      className="analysis"
                      onClick={() => show(i.name)}
                    >
                      <b>
                        {i.name} · {pct(i.uptime)}
                      </b>{" "}
                      Average {ms(i.avg)}　 P95 {ms(i.p95)}　 P99 {ms(i.p99)}
                      <div className="flex gap-1">
                        {i.heat.map((s, j) => (
                          <span
                            className={s || "Unknown"}
                            key={j}
                            title={
                              date(now - hours * 3600 + j * hours * 75) +
                              " · " +
                              (s || "No samples")
                            }
                          />
                        ))}
                      </div>
                    </button>
                  ))}
                </section>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
        <footer>
          Outage Sentinel 2.0　 ·　 HTTP reachability from this host　 ·　
          Uptime excludes unknown checks
        </footer>
      </main>
      <Dialog.Root open={!!modal} onOpenChange={(o) => !o && show("")}>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content className="card dialog" aria-describedby={undefined}>
          <Dialog.Title className="flex items-center gap-3">
            {selected && <AppIcon name={modal} />}
            {modal}
            <Dialog.Close className="ml-auto">
              <X />
            </Dialog.Close>
          </Dialog.Title>
          {error && <p role="alert">{error}</p>}
          {modal === "Incident replay" && playback && (
            <Suspense>
              <Replay incident={playback} names={items.map((i) => i.name)} />
            </Suspense>
          )}
          {selected && (
            <>
              {remoteMode && (
                <p>
                  {region} ·{" "}
                  {projected.find((i) => i.name === selected.name)?.state} ·{" "}
                  {projected.find((i) => i.name === selected.name)?.reading}
                </p>
              )}
              {remoteMode && <small>Local probe</small>}
              {badge(state(selected))}
              {selected.name === sim && (
                <p className="eventNote">
                  Simulated {d.simulation[sim]} · The following measurements are
                  live.
                </p>
              )}
              {active
                .filter((i) => i.name === selected.name)
                .map((i) => (
                  <p key={i.id}>
                    Open since {date(i.start)} · {i.detail}
                  </p>
                ))}
              <p>
                {reported.length
                  ? reported
                      .map(
                        (n) =>
                          n +
                          " " +
                          (fresh[n][selected.name]?.code || "No response"),
                      )
                      .join(" · ")
                  : "Local result. Check regional reachability separately."}
              </p>
              <button
                className="box"
                onClick={() => {
                  chooseTarget(selected.name);
                  nav("Regions");
                  window.scrollTo(0, 0);
                }}
              >
                Regional coverage <ArrowUpRight />
              </button>
              <p>
                {selected.detail} · Latest {ms(selected.ms)} · Average{" "}
                {ms(selected.avg)}
              </p>
              {period}
              <Suspense>
                <Chart series={selected.series} />
              </Suspense>
              <p>
                P95 {ms(selected.p95)}　 P99 {ms(selected.p99)}　 Uptime{" "}
                {pct(selected.uptime)}
              </p>
              <label>
                <input
                  type="checkbox"
                  checked={!config.muted.includes(modal)}
                  onChange={(e) =>
                    post("settings", {
                      ...config,
                      muted: e.target.checked
                        ? config.muted.filter((n) => n !== modal)
                        : [...config.muted, modal],
                    })
                  }
                />{" "}
                Enable alerts for this service
              </label>
              <div className="heading">
                <button className="box" onClick={() => post("check")}>
                  Check all
                </button>
                <a href={selected.url} target="_blank" rel="noreferrer">
                  Open service ↗
                </a>
              </div>
              {incidentList(
                d.incidents.filter((i) => i.name === modal).slice(0, 3),
              )}
            </>
          )}
          {modal === "Notifications" && (
            <>
              <button className="box" onClick={() => show("Settings")}>
                Alert settings
              </button>
              {incidentList(d.incidents.slice(0, 10))}
            </>
          )}
          {modal === "Simulation" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                post(
                  "simulate?" +
                    new URLSearchParams(new FormData(e.currentTarget) as any),
                );
                window.scrollTo(0, 0);
              }}
            >
              <p>
                Preview a failure. Checks, alerts and history continue using
                real results.
              </p>
              <select name="name">
                {items.map((i) => (
                  <option key={i.name}>{i.name}</option>
                ))}
              </select>
              <select name="state">
                <option>Down</option>
                <option>Slow</option>
              </select>
              <button className="primary">Start simulation</button>
            </form>
          )}
          {modal === "Settings" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                post("settings", {
                  ...config,
                  threshold: +f.get("threshold")!,
                  cooldown: +f.get("cooldown")!,
                  quietStart: +f.get("quietStart")!,
                  quietEnd: +f.get("quietEnd")!,
                  native: f.has("native"),
                });
              }}
            >
              {(
                ["threshold", "cooldown", "quietStart", "quietEnd"] as const
              ).map((n, j) => (
                <label key={n}>
                  {
                    [
                      "Slow threshold (ms)",
                      "Alert cooldown (min)",
                      "Quiet hours start (0–23)",
                      "Quiet hours end (0–23)",
                    ][j]
                  }
                  <input
                    name={n}
                    type="number"
                    required
                    min={j ? 0 : 100}
                    max={[60000, 1440, 23, 23][j]}
                    defaultValue={config[n]}
                  />
                </label>
              ))}
              <p>
                Equal hours disable quiet time. Server alerts follow server
                time.
              </p>
              <label>
                macOS notifications
                <input
                  type="checkbox"
                  name="native"
                  defaultChecked={config.native}
                />
              </label>
              <label>
                Browser alerts (immediate)
                <input
                  type="checkbox"
                  checked={browser}
                  onChange={async () => {
                    if (
                      !browser &&
                      (!("Notification" in window) ||
                        (await Notification.requestPermission()) !== "granted")
                    ) {
                      warn("Browser notifications unavailable or blocked");
                      return;
                    }
                    localStorage.alerts = browser ? "no" : "yes";
                    toggle(!browser);
                  }}
                />
              </label>
              <button className="primary">Save settings</button>
              <button
                type="button"
                className="box"
                onClick={() => show("Simulation")}
              >
                <FlaskConical />
                Simulate outage
              </button>
            </form>
          )}
        </Dialog.Content>
      </Dialog.Root>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={client}>
    <App />
  </QueryClientProvider>,
);
