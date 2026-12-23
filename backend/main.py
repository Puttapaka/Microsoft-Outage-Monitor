import asyncio
import csv
import hmac
import io
import json
import math
import ssl
import os
import smtplib
import sqlite3
import sys
import time
from contextlib import asynccontextmanager
from email.message import EmailMessage
from pathlib import Path

import httpx
from dotenv import load_dotenv
from backend.regional import COUNTRIES, regional
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import StreamingResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from starlette.middleware.trustedhost import TrustedHostMiddleware

ROOT = Path(__file__).resolve().parents[1]
load_dotenv(ROOT / ".env")
env = os.getenv
services = {
    "Teams": "teams.microsoft.com/v2/",
    "Outlook": "outlook.office.com/mail/",
    "Microsoft 365": "m365.cloud.microsoft",
    "Entra ID": "login.microsoftonline.com",
    "SharePoint": "sharepoint.com",
    "OneDrive": "onedrive.live.com",
    "Azure Portal": "portal.azure.com",
    "Admin Center": "admin.microsoft.com",
    "Power BI": "app.powerbi.com",
    "Defender": "security.microsoft.com",
}
regions = list(COUNTRIES.values())
db = sqlite3.connect(
    env("SENTINEL_DB", str(ROOT / "sentinel.sqlite")), isolation_level=None
)
db.row_factory = sqlite3.Row
db.executescript("""
pragma journal_mode=WAL;
create table if not exists samples(t integer,name text,ms integer,state text,detail text);
create index if not exists history on samples(t);
create table if not exists incidents(id integer primary key,name text,state text,start integer,end integer,detail text);
create table if not exists settings(data text);
create table if not exists remote(region text primary key,t integer,data text);
""")


class Settings(BaseModel):
    threshold: int = Field(3000, ge=100, le=60000)
    cooldown: int = Field(5, ge=0, le=1440)
    quietStart: int = Field(0, ge=0, le=23)
    quietEnd: int = Field(0, ge=0, le=23)
    native: bool = False
    muted: list[str] = []


saved = db.execute("select data from settings").fetchone()
settings = Settings.model_validate_json(saved[0]) if saved else Settings()
revision = 0
last_alert = {}
simulation = {}
lock = asyncio.Lock()
tenant = None


def changed():
    global revision
    revision += 1


async def probe(client, path):
    start = time.monotonic()
    try:
        async with client.stream("GET", "https://" + path) as res:
            ms = round((time.monotonic() - start) * 1000)
            code = res.status_code
            state = (
                "Down"
                if code >= 500
                else "Unknown"
                if code >= 400
                else "Slow"
                if ms > settings.threshold
                else "Up"
            )
            return ms, state, f"HTTP {code}"
    except httpx.HTTPError as exc:
        return None, "Down", type(exc).__name__


async def measure():
    async with httpx.AsyncClient(timeout=8) as client:
        results = await asyncio.gather(*(probe(client, p) for p in services.values()))
    if all(r[0] is None for r in results):
        results = [
            (None, "Unknown", "No endpoints reachable · " + r[2]) for r in results
        ]
    return dict(zip(services, results))


def email(message):
    mail = EmailMessage()
    mail["Subject"] = "Outage Sentinel"
    mail["From"], mail["To"] = env("SMTP_USER"), env("ALERT_TO")
    mail.set_content(message)
    with smtplib.SMTP_SSL(
        env("SMTP_HOST"), 465, timeout=10, context=ssl.create_default_context()
    ) as smtp:
        smtp.login(env("SMTP_USER"), env("SMTP_PASSWORD"))
        smtp.send_message(mail)


async def notify(message):
    jobs = []
    if settings.native and sys.platform == "darwin":
        jobs.append(
            asyncio.create_subprocess_exec(
                "osascript",
                "-e",
                f'display notification "{message}" with title "Outage Sentinel"',
            )
        )
    if env("SMTP_HOST"):
        jobs.append(asyncio.to_thread(email, message))
    async with httpx.AsyncClient() as client:
        for key in ["WEBHOOK_URL", "TEAMS_URL"]:
            if env(key):
                jobs.append(client.post(env(key), json={"text": message}))
        for result in await asyncio.gather(*jobs, return_exceptions=True):
            if (
                isinstance(result, Exception)
                or getattr(result, "status_code", 200) >= 400
            ):
                print("Notification delivery failed", file=sys.stderr)


def record(results, now):
    hour = time.localtime(now).tm_hour
    a, b = settings.quietStart, settings.quietEnd
    quiet = a <= hour < b if a <= b else hour >= a or hour < b
    for name, (ms, state, detail) in results.items():
        prev = db.execute(
            "select state from samples where name=? order by rowid desc limit 1",
            (name,),
        ).fetchone()
        db.execute(
            "insert into samples values(?,?,?,?,?)", (now, name, ms, state, detail)
        )
        issue = db.execute(
            "select * from incidents where name=? and end is null", (name,)
        ).fetchone()
        if state == "Unknown" or (state != "Up" and (not prev or prev[0] != state)):
            continue
        if (issue and issue["state"] == state) or (not issue and state == "Up"):
            continue
        if issue:
            db.execute("update incidents set end=? where id=?", (now, issue["id"]))
        if state != "Up":
            db.execute(
                "insert into incidents(name,state,start,detail) values(?,?,?,?)",
                (name, state, now, detail),
            )
        if (
            not quiet
            and name not in settings.muted
            and (
                state == "Up" or now - last_alert.get(name, 0) >= settings.cooldown * 60
            )
        ):
            last_alert[name] = now
            asyncio.create_task(notify(f"{name} · {state} · {detail}"))
    db.execute("delete from samples where t<?", (now - 2592000,))
    changed()


async def check():
    if not lock.locked():
        async with lock:
            results = await measure()
            record(results, int(time.time()))


async def monitor():
    while True:
        try:
            await check()
        except Exception:
            import traceback

            traceback.print_exc()
        await asyncio.sleep(60)


async def graph():
    global tenant
    while env("GRAPH_TOKEN"):
        try:
            async with httpx.AsyncClient() as client:
                res = await client.get(
                    "https://graph.microsoft.com/v1.0/admin/serviceAnnouncement/healthOverviews",
                    headers={"Authorization": "Bearer " + env("GRAPH_TOKEN")},
                )
                tenant = [
                    f"{x['service']} · {x['status']}"
                    for x in res.raise_for_status().json()["value"]
                ]
        except Exception:
            tenant = ["Tenant data unavailable. Check token and permissions."]
        changed()
        await asyncio.sleep(300)


@asynccontextmanager
async def lifespan(app):
    tasks = [asyncio.create_task(fn()) for fn in (monitor, graph)]
    yield
    for task in tasks:
        task.cancel()


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None)
app.add_middleware(
    TrustedHostMiddleware, allowed_hosts=["localhost", "127.0.0.1", "testserver"]
)


@app.middleware("http")
async def guard(request: Request, call_next):
    if request.method == "POST" and request.headers.get("x-sentinel") != "1":
        return Response(status_code=403)
    return await call_next(request)


@app.post("/api/regional")
async def public_checks(service: str):
    if service not in services:
        raise HTTPException(400)
    if env("GLOBALPING_ENABLED", "1") == "0":
        raise HTTPException(403, "Public regional checks disabled")
    return await regional(services[service])


@app.post("/api/check")
async def refresh():
    await check()


@app.post("/api/settings")
async def configure(data: Settings):
    global settings
    settings = data
    db.execute(
        "insert or replace into settings(rowid,data) values(1,?)",
        (data.model_dump_json(),),
    )
    changed()


@app.post("/api/simulate")
async def simulate(name: str = "", state: str = "Down"):
    if (name and name not in services) or state not in ("Slow", "Down"):
        raise HTTPException(400)
    simulation.clear()
    if name:
        simulation[name] = state
    changed()


class Measurement(BaseModel):
    ms: int = Field(ge=0, le=120000)
    code: int = Field(ge=0, le=599)


@app.post("/api/report")
async def report(region: str, data: dict[str, Measurement], request: Request):
    key = env("AGENT_KEY")
    if not key or not hmac.compare_digest(
        request.headers.get("authorization", ""), "Bearer " + key
    ):
        raise HTTPException(403)
    if region not in regions or data.keys() != services.keys():
        raise HTTPException(400)
    db.execute(
        "insert or replace into remote values(?,?,?)",
        (
            region,
            int(time.time()),
            json.dumps({k: v.model_dump() for k, v in data.items()}),
        ),
    )
    changed()


@app.get("/api/events")
async def events():
    async def stream():
        seen = -1
        while True:
            if seen != revision:
                seen = revision
                yield f"data: {seen}\n\n"
            else:
                yield ": ping\n\n"
            await asyncio.sleep(2)

    return StreamingResponse(stream(), media_type="text/event-stream")


@app.get("/api/incidents.csv")
async def export():
    out = io.StringIO()
    writer = csv.writer(out)
    writer.writerow(
        ["ID", "Service", "State", "Start (Unix)", "End (Unix)", "Evidence"]
    )
    writer.writerows(db.execute("select * from incidents order by id desc"))
    return Response(out.getvalue(), media_type="text/csv")


@app.get("/api/incidents/{incident_id}/checks")
async def replay(incident_id: int):
    incident = db.execute(
        "select * from incidents where id=?", (incident_id,)
    ).fetchone()
    if not incident:
        raise HTTPException(404)
    start, end = incident["start"], incident["end"] or int(time.time())
    # Keep the opening and closing checks and sample long incidents evenly.
    times = [
        r[0]
        for r in db.execute(
            "select distinct t from samples where t between ? and ? order by t",
            (start - 180, end + 90),
        )
    ]
    if len(times) > 120:
        times = sorted(
            set(times[:4] + times[-4:] + times[:: math.ceil(len(times) / 110)])
        )
    frames = []
    for t in times:
        samples = {
            r["name"]: dict(r)
            for r in db.execute("select * from samples where t=?", (t,))
        }
        frames.append({"t": t, "samples": samples})
    return frames


@app.get("/api/status")
async def status(hours: int = 24):
    if hours not in (1, 24, 168, 720):
        raise HTTPException(400)
    now = int(time.time())
    start = now - hours * 3600
    rows = {name: [] for name in services}
    for row in db.execute("select * from samples where t>=? order by t", (start,)):
        rows[row["name"]].append(row)
    items = []
    for name, history in rows.items():
        latest = dict(history[-1]) if history else {"name": name}
        if now - latest.get("t", 0) > 150:
            latest.update(state="Unknown", ms=None, detail="Waiting for a fresh check")
        counts = [r["state"] for r in history if r["state"] != "Unknown"]
        values = sorted(r["ms"] for r in history if r["ms"] is not None)
        buckets = [[] for _ in range(48)]
        for row in history:
            buckets[min(47, (row["t"] - start) // (hours * 75))].append(row["state"])
        items.append(
            dict(
                **latest,
                url="https://" + services[name],
                series=[
                    [r["t"], r["ms"]]
                    for r in history[:: -max(1, math.ceil(len(history) / 500))][::-1]
                ],
                heat=[
                    min(bucket, key=["Down", "Slow", "Unknown", "Up"].index)
                    if bucket
                    else ""
                    for bucket in buckets
                ],
                uptime=100 * (1 - counts.count("Down") / len(counts))
                if counts
                else None,
                avg=round(sum(values) / len(values)) if values else None,
                p95=values[math.ceil(0.95 * len(values)) - 1] if values else None,
                p99=values[math.ceil(0.99 * len(values)) - 1] if values else None,
            )
        )
    return dict(
        items=items,
        settings=settings,
        simulation=simulation,
        tenant=tenant,
        incidents=[
            dict(r)
            for r in db.execute("select * from incidents order by id desc limit 500")
        ],
        lastReports={
            r["region"]: r["t"] for r in db.execute("select region,t from remote")
        },
        regions={
            r["region"]: json.loads(r["data"])
            for r in db.execute("select * from remote where t>?", (now - 150,))
        },
    )


app.mount(
    "/", StaticFiles(directory=ROOT / "frontend/dist", html=True, check_dir=False)
)
