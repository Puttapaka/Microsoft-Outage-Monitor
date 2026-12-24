"""Public HTTPS samples. No account, tenant, or device data is sent as payload."""

import asyncio
import time
from datetime import datetime

import httpx
from fastapi import HTTPException

COUNTRIES = dict(
    zip(
        "IN AE US GB DE SG AU JP".split(),
        ["India", "UAE", "USA", "UK", "Germany", "Singapore", "Australia", "Japan"],
    )
)
INTERVAL = 135
cache = {}
lock = asyncio.Lock()
pause_until = 0


def parse(data):
    readings = {}
    for entry in data["results"]:
        probe, result = entry["probe"], entry["result"]
        name = COUNTRIES.get(probe["country"])
        if not name or result.get("status") == "in-progress":
            continue
        total = (result.get("timings") or {}).get("total")
        code = result.get("statusCode")
        readings[name] = dict(
            city=probe["city"],
            code=code,
            ms=round(total) if code and isinstance(total, (int, float)) else None,
        )
    stamp = datetime.fromisoformat(data["createdAt"].replace("Z", "+00:00"))
    return dict(id=data["id"], t=int(stamp.timestamp()), readings=readings)


async def measure(client, endpoint):
    host, _, path = endpoint.partition("/")
    res = await client.post(
        "measurements",
        json={
            "type": "http",
            "target": host,
            "locations": [{"country": code, "limit": 1} for code in COUNTRIES],
            "measurementOptions": {
                "protocol": "HTTPS",
                "request": {"method": "GET", "path": "/" + path},
            },
        },
    )
    job = res.raise_for_status().json()["id"]
    for delay in (1, 2, 3, 4, 5, 5):
        await asyncio.sleep(delay)
        res = await client.get("measurements/" + job)
        data = res.raise_for_status().json()
        if data["status"] == "finished":
            return parse(data)
    raise TimeoutError()


async def regional(endpoint):
    global pause_until
    async with lock:
        now = time.time()
        previous = cache.get(endpoint)
        if previous and now - previous["t"] < INTERVAL:
            return previous
        if now >= pause_until:
            try:
                async with httpx.AsyncClient(
                    base_url="https://api.globalping.io/v1/",
                    timeout=10,
                    headers={"User-Agent": "OutageSentinel/2.0"},
                ) as client:
                    sample = await asyncio.wait_for(
                        measure(client, endpoint), timeout=32
                    )
                    cache[endpoint] = sample
                    return sample
            except (
                TimeoutError,
                asyncio.TimeoutError,
                httpx.HTTPError,
                ValueError,
                KeyError,
                TypeError,
            ) as error:
                limited = (
                    isinstance(error, httpx.HTTPStatusError)
                    and error.response.status_code == 429
                )
                pause_until = time.time() + (135 if limited else 25)
        raise HTTPException(
            503, "Regional checks temporarily unavailable. Retrying automatically."
        )
