"""Run on a remote host with an SSH forward to the Sentinel server."""

import asyncio
import os

import httpx

os.environ["SENTINEL_DB"] = ":memory:"
from backend.main import measure, regions


async def run():
    region = os.environ["AGENT_REGION"]
    if region not in regions:
        raise ValueError(f"Choose one of {regions}")
    headers = {"X-Sentinel": "1", "Authorization": "Bearer " + os.environ["AGENT_KEY"]}
    async with httpx.AsyncClient(trust_env=False) as client:
        while True:
            results = await measure()
            data = {
                name: {
                    "ms": ms or 0,
                    "code": int(detail.split()[1]) if detail.startswith("HTTP ") else 0,
                }
                for name, (ms, _, detail) in results.items()
            }
            try:
                response = await client.post(
                    "http://127.0.0.1:18000/api/report",
                    params={"region": region},
                    json=data,
                    headers=headers,
                )
                response.raise_for_status()
            except httpx.HTTPError as error:
                print("Report failed", type(error).__name__, flush=True)
            await asyncio.sleep(60)


if __name__ == "__main__":
    asyncio.run(run())
