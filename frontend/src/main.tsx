import { createRoot } from "react-dom/client";
import { useState, useEffect, lazy, Suspense } from "react";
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
  Broadcast as RadioTower,
  Flask as FlaskConical,
  ArrowUpRight,
  Monitor,
  ShieldCheck,
} from "@phosphor-icons/react";
import { motion } from "motion/react";
import * as Dialog from "@radix-ui/react-dialog";
import "@fontsource-variable/geist";
import "@fontsource/ibm-plex-mono/500.css";
import "./style.css";
const Relief = lazy(() => import("./Relief"));
import { AppIcon } from "./Icons";
const Globe = lazy(() => import("./Globe"));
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
type Data = {
  items: Service[];
  simulation: Record<string, string>;
  settings: Config;
  tenant: string[] | null;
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
function App() {
  const [highlight, mark] = useState("");
  const [page, go] = useState("Overview"),
    [modal, show] = useState(""),
    [hours, range] = useState(24),
    [q, search] = useState(""),
    [region, select] = useState("India");
  const [light, theme] = useState(localStorage.theme !== "dark"),
    [wide, expand] = useState(false),
    [busy, spin] = useState(false),
    [error, warn] = useState("");
  const [browser, toggle] = useState(localStorage.alerts === "yes"),
    [now, tick] = useState(Date.now() / 1000);
  const {
    data: d,
    isError,
    refetch,
  } = useQuery<Data>({
    queryKey: ["status", hours],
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
    events.onmessage = () => client.invalidateQueries();
    const timer = setInterval(() => tick(Date.now() / 1000), 1000);
    const full = () => expand(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", full);
    return () => {
      events.close();
      clearInterval(timer);
      document.removeEventListener("fullscreenchange", full);
    };
  }, []);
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
    d.simulation[i.name] || (stale ? "Unknown" : i.state);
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
  const incidentList = (list: Data["incidents"]) =>
    list.length ? (
      list.map((i) => (
        <div className="incident" key={i.id}>
          <div className="flex items-center gap-2">
            <AppIcon name={i.name} />
            <b>{i.name}</b>
            {badge(i.state)}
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
  const globe = (
    <section className="card world">
      <div className="heading">
        <h2>Probe network</h2>
        <button aria-label="View regions" onClick={() => nav("Regions")}>
          <ArrowUpRight />
        </button>
      </div>
      <Suspense>
        <Globe
          active={Object.keys(d.regions)}
          light={light}
          open={(n) => {
            select(n);
            nav("Regions");
          }}
          stats={Object.fromEntries(
            Object.entries(d.regions).map(([name, results]) => [
              name,
              ms(
                avg(
                  Object.values(results)
                    .filter((v) => v.code > 0)
                    .map((v) => v.ms),
                ),
              ),
            ]),
          )}
        />
      </Suspense>
      <div className="probe">
        <Monitor />
        <div>
          <b>Local probe</b>
          <p>This device</p>
        </div>
        {badge(stale ? "Unknown" : "Up")}
      </div>
      <button className="probe" onClick={() => nav("Regions")}>
        <RadioTower />
        {Object.keys(d.regions).length} of 8 remote probes online{" "}
        <ChevronRight />
      </button>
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
  return (
    <div className={(light ? "light " : "") + (wide ? "wide" : "")}>
      <header>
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
          <nav>
            {tabs.map((name) => {
              return (
                <button
                  key={name}
                  className={page === name ? "chosen" : ""}
                  onClick={() => nav(name)}
                >
                  {name}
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
        {sim && (
          <div className="warning">
            Simulation · {sim} {d.simulation[sim]}{" "}
            <button onClick={() => post("simulate")}>End simulation</button>
          </div>
        )}
        {isError && (
          <div className="warning">
            Server disconnected · Showing saved data
          </div>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="title">
          <h1>{page === "Overview" ? "Microsoft 365" : page}</h1>
          <div className="tools">
            {page === "Overview" && (
              <span className={"live " + (stale ? "Unknown" : "Up")}>
                <i />
                {stale ? "Waiting" : "Live"}
              </span>
            )}
            {period}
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
        <motion.div
          initial={
            matchMedia("(prefers-reduced-motion: reduce)").matches
              ? false
              : { opacity: 0, y: 5 }
          }
          animate={{ opacity: 1, y: 0 }}
          key={page}
        >
          {page === "Overview" && (
            <>
              <section className={issues.length ? "hero affected" : "hero"}>
                <div className="copy">
                  <h2 aria-live="polite">
                    {issues.length ? (
                      issues.length +
                      " service" +
                      (issues.length > 1 ? "s" : "") +
                      " affected"
                    ) : unknown ? (
                      "Health unconfirmed"
                    ) : (
                      <>
                        All systems
                        <br />
                        operational<span>.</span>
                      </>
                    )}
                  </h2>
                  <p>
                    {last
                      ? "Last checked " +
                        Math.max(0, Math.floor(now - last)) +
                        "s ago"
                      : "Waiting for first check"}
                    {" · Local probe"}
                  </p>
                </div>
                {stale ? (
                  <p className="pending">Waiting for fresh response times</p>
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
              </section>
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
                        Number(issues.includes(b)) - Number(issues.includes(a)),
                    )
                    .map((i) => (
                      <button
                        key={i.name}
                        className={issues.includes(i) ? "line failed" : "line"}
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
                <h2>Remote probes</h2>
                <p>
                  Only agents reporting in the last 150 seconds appear online.
                  Select a location for its latest results.
                </p>
                {countries.map((n) => (
                  <button
                    className={"box " + (n === region ? "chosen" : "")}
                    key={n}
                    onClick={() => select(n)}
                  >
                    {n} · {d.regions[n] ? "Online" : "Offline"}
                  </button>
                ))}
                <h2>{region}</h2>
                {d.regions[region] ? (
                  Object.entries(d.regions[region]).map(([n, v]) => (
                    <p key={n}>
                      {n} ·{" "}
                      {v.code
                        ? "HTTP " + v.code + " · " + ms(v.ms)
                        : "No response"}
                    </p>
                  ))
                ) : (
                  <p>No fresh measurements from this location.</p>
                )}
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
              {incidentList([...active, ...recent.filter((i) => i.end)])}
            </section>
          )}
          {page === "Analytics" && (
            <section className="card pad">
              <h2>Availability & response time</h2>
              <p>
                Mean recovery time ·{" "}
                {resolved.length
                  ? avg(resolved.map((i) => (i.end - i.start) / 60)) + " min"
                  : "No resolved incidents"}
                　 /　48 intervals, oldest first. Gray indicates missing or
                unknown data.
              </p>
              {items.map((i) => (
                <button
                  key={i.name}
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
          {selected && (
            <>
              {badge(state(selected))}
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
                nav("Overview");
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
