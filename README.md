# Outage Sentinel 2.0

![Version](https://img.shields.io/badge/version-2.0.0-7555ed) ![Local monitoring](https://img.shields.io/badge/monitor-local-16a886)

Track ten Microsoft web endpoints from your own network. Review response times, investigate failures, and compare local results with public probes in eight countries.

![Dashboard with service health, a response time plot and service index](docs/dashboard.png)

[Regions preview](docs/regions.png) · [Mobile preview](docs/mobile.png) · [Outage preview with test data](docs/outage-example.png) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md)

## Start locally

Install Python 3.9–3.12 with venv, Node.js 24 or 26, npm and curl. Python 3.12 is recommended. On macOS double-click **start-sentinel.command** or run the following from this directory on macOS or Linux.

```sh
./run.sh
```

The first launch needs internet access to install dependencies and build the UI. Open [the dashboard](http://127.0.0.1:8000). Leave the terminal open for monitoring. Press Ctrl+C to stop. Set PORT to change the port or OPEN_BROWSER=0 to skip auto-opening on macOS.

With Docker and a recent Compose v2 you can instead run `docker compose up --build -d`. Use `docker compose down` to stop. Docker stores history in a named volume and checks from inside the container. Native Mac alerts require the native launcher.

## Service console

The Three.js console shows one key per service. Hover or focus a key to read its measurement. Select it for details. The same keys move between a grid on Overview, a relative latency profile on Analytics, two arcs around a wireframe globe on Regions and an incident ruler on Incidents. Analytics uses square-root scaling. The ruler follows service order and its ticks grow with the number of incidents started in range, up to five. Reduced motion skips the morph. A keyboard-accessible HTML layout takes over without WebGL2.

The first failed check changes the console immediately. Amber indicates a slow response. Red indicates an unreachable endpoint. A second consecutive failure in the same state opens an incident and starts the incident timer. If measurements stop, a pending state preserves the open incident. A successful check closes it and briefly shows recovery. The simulation control previews these visual changes without writing artificial measurements or incidents.

Choose **Replay checks** from a recorded incident to review samples around the event. Play or scrub through the recording, then select a service to follow it. Replays use retained local samples and can include up to three minutes before confirmation and 90 seconds after closure. They never change the live monitor.

## Explore

- **Overview** shows the latest round. Click any row for a latency chart, HTTP evidence, incidents, alert preference and link to the service. The expand icon opens fullscreen command center mode. The availability strip shows the worst state in each of 48 time intervals. Pale bars indicate no observations.
- **Analytics** compares means, P95, P99 and sampled availability over one hour, one day, a week or 30 days. Hover over the 48 heatmap cells for the worst state per interval. Charts downsample long ranges. Percentiles use all timed samples.
- **Regions** measures the selected Microsoft endpoint from eight countries using [Globalping](https://globalping.io/). Select a service from the menu, then a country to compare the public probe with this device. The globe highlights the selected location with an orange ring. The Globalping link opens the source record.
- **Incidents** shows open incidents and recent transitions. The UI uses the latest 500 records. CSV export includes all records with Unix timestamps.
- **Settings** lets you change the latency threshold, quiet hours and alert cooldown. Simulate an outage or slowdown to preview a state change. The simulation affects the displayed status across clients until ended or restarted. Real probes continue to drive history, incidents and alerts.

## Explore the 3D response history

In Analytics, the Three.js surface shows up to 36 recent chart samples. Services run left to right in index order, with the newest measurements at the front. Height uses a square-root scale. Numbered points are measurements and the mesh between them is interpolated. A fresh installation needs at least two rounds to form a surface.

- Drag to turn the plot. Focus a numbered point and use the arrow keys to rotate with the keyboard.
- Scrub the timeline to highlight an earlier sample in orange. **Go live** returns to the newest reading. The service table and summary stay live.
- Hover over a service row or a point to see its value for the selected sample. Click the point or press Enter for service details.
- Expand the plot for closer inspection. Reset restores the camera and live sample.

The plot renders on demand. When WebGL2 is unavailable the browser uses an interactive SVG projection.

## Interpret the data

FastAPI checks ten public HTTPS URLs concurrently at startup and 60 seconds after each round. Latency measures time to response headers, including connection setup. Successful responses and redirects indicate reachability. A slow response exceeds the configured threshold. A server error or transport failure indicates an unreachable endpoint. HTTP 4xx responses are unknown. If every connection fails, the whole round becomes unknown. Data older than 150 seconds is stale.

The first bad sample changes the row immediately. Two consecutive samples in the same failing state open an incident. A healthy response closes it. Uptime is the percentage of known samples that were reachable, including slow responses. The dashboard averages service percentages with observations. Empty periods and unknown results are excluded. A new installation has limited history even if the selector says 24 hours. SQLite retains up to 30 days of samples. Incidents and preferences persist separately.

These checks cannot verify authenticated workflows such as sending a Teams message or prove a global outage. Compare the same endpoint across locations and review tenant health before drawing conclusions. The dashboard uses server-sent events with periodic refresh. It needs a running backend, so GitHub Pages alone cannot serve the monitor.

## Public regional measurements

Opening Regions requests one public HTTPS GET per country for the selected service. Only the fixed public endpoint, request options and country codes are submitted. The provider sees the requesting IP address and results can be public. No Microsoft sign-in or tenant credentials are included. Set GLOBALPING_ENABLED=0 in .env and restart to disable this feature.

The server caches each service for 135 seconds. While Regions is visible, the client checks for updates every 15 seconds. Samples expire after 180 seconds. Public quotas are shared by IP, so frequent switching or multiple users can temporarily exhaust them. A failed request does not change the local incident log.

A response or redirect establishes public web reachability from one probe at that instant. The city and network may change. Times include different network paths and measurement methods. A 4xx response is inconclusive, and one failed probe cannot establish a country-wide outage. Expand Private agents to compare fixed locations separately.

## Optional integrations

Copy .env.example to .env and restart after changes. Leave unused values empty.

| Feature | Configuration |
| --- | --- |
| Browser | Enable in Settings and grant permission. Keep a dashboard tab open. Browser quiet hours use the device clock. |
| macOS | Enable native notifications in Settings. Allow notifications for the script host. |
| Email | Set SMTP_HOST, SMTP_USER, SMTP_PASSWORD and ALERT_TO for SMTP over TLS on port 465. |
| Teams and webhooks | Set TEAMS_URL or WEBHOOK_URL to an HTTPS receiver accepting a JSON object with a text field. For Teams configure a workflow to post that text to your channel. |
| Tenant health | Supply GRAPH_TOKEN with access to the Microsoft Graph service health overview API (ServiceHealth.Read.All). Regions lists the returned statuses. Replace expired tokens manually. |
| Remote checks | Set AGENT_KEY to the same long random secret on the monitor and each trusted agent. |

Server notifications follow the server clock. Per-service mute and quiet hours apply to failures and recovery. Recovery bypasses the failure cooldown. Delivery is best effort.

### Add a remote probe

On a trusted machine in the target region, install backend/requirements.txt in a Python environment and set AGENT_REGION to India, UAE, USA, UK, Germany, Singapore, Australia or Japan. Set AGENT_KEY locally. Keep other integration credentials on the monitor only.

Use a private tunnel. For example, from the monitor machine open a reverse SSH forward to the agent, replacing the example host.

```sh
ssh -N -R 127.0.0.1:18000:127.0.0.1:8000 user@agent-host
```

On the remote host run `python -m backend.agent` from the project root with the environment activated. Remote reports update the latest regional snapshot only. Local measurements drive the main uptime and alerts.

## Troubleshooting

- **No measurements** — check connectivity, DNS, firewall and certificate trust from the host running the backend. Inspect the service detail for the response or error.
- **Port busy** — try `PORT=8001 ./run.sh`.
- **Missing globe** — enable WebGL 2 or use the flat map.
- **Development** — the React and TypeScript UI uses Vite, Tailwind, Radix Dialog, TanStack Query, Motion, Phosphor, ECharts and React Three Fiber. The globe uses world-atlas land geometry. Geist and IBM Plex Mono are served locally. The previous version remains available at commit 41301b3. Its server.py, static assets and ignored history.json are independent of v2.

Independent project. Microsoft and its product names belong to their respective owners. Service icons are illustrative.
