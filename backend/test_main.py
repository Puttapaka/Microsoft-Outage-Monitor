import os
import time
import unittest
from unittest.mock import AsyncMock, patch

os.environ["SENTINEL_DB"] = ":memory:"
from backend import main as m
import httpx


class MonitorTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        for table in ("samples", "incidents", "remote"):
            m.db.execute("delete from " + table)
        m.simulation.clear()
        m.last_alert.clear()

    @patch.object(m, "notify", new_callable=AsyncMock)
    async def test_recovery(self, alert):
        t = int(time.time()) - 10
        failed = {"Teams": (None, "Down", "Timeout")}
        m.record(failed, t)
        self.assertFalse((await m.status())["incidents"])
        m.record(failed, t + 1)
        m.record(failed, t + 2)
        m.record({"Teams": (None, "Unknown", "Offline")}, t + 3)
        self.assertIsNone((await m.status())["incidents"][0]["end"])
        m.record({"Teams": (50, "Up", "HTTP 200")}, t + 5)
        status = await m.status()
        self.assertEqual(status["incidents"][0]["end"], t + 5)
        self.assertEqual(status["items"][0]["uptime"], 25)
        frames = await m.replay(status["incidents"][0]["id"])
        self.assertEqual(
            [f["samples"]["Teams"]["state"] for f in frames],
            ["Down", "Down", "Down", "Unknown", "Up"],
        )
        self.assertEqual(alert.call_count, 2)

    async def test_simulation(self):
        await m.simulate("Teams")
        data = await m.status()
        self.assertEqual(data["simulation"], {"Teams": "Down"})
        self.assertEqual(data["items"][0]["state"], "Unknown")
        self.assertEqual(data["incidents"], [])
        await m.simulate()
        self.assertFalse(m.simulation)

    @patch.object(m, "probe", return_value=(None, "Down", "Timeout"))
    async def test_offline(self, probe):
        self.assertTrue(all(r[1] == "Unknown" for r in (await m.measure()).values()))

    async def test_agent(self):
        with patch.dict(os.environ, AGENT_KEY="test"):
            await self.agent_checks()

    async def agent_checks(self):
        client = httpx.AsyncClient(
            transport=httpx.ASGITransport(app=m.app), base_url="http://testserver"
        )
        self.assertFalse((await m.status())["lastReports"])
        url = "/api/report?region=India"
        data = {name: {"code": 200, "ms": 10} for name in m.services}
        headers = {"X-Sentinel": "1"}
        self.assertEqual(
            (await client.post(url, headers=headers, json=data)).status_code, 403
        )
        headers["Authorization"] = "Bearer test"
        self.assertEqual(
            (await client.post(url, headers=headers, json=data)).status_code, 200
        )
        self.assertIn("India", (await m.status())["regions"])
        m.db.execute("update remote set t=0")
        self.assertFalse((await m.status())["regions"])
        self.assertEqual((await m.status())["lastReports"], {"India": 0})

    async def test_public_regions(self):
        from backend.regional import parse

        data = parse(
            {
                "id": "test",
                "createdAt": "2026-01-01T00:00:00Z",
                "results": [
                    {
                        "probe": {"country": "AE", "city": "Dubai"},
                        "result": {"statusCode": 302, "timings": {"total": 87.6}},
                    },
                    {
                        "probe": {"country": "GB", "city": "London"},
                        "result": {"status": "failed"},
                    },
                ],
            }
        )
        self.assertEqual(data["readings"]["UAE"], dict(ms=88, code=302, city="Dubai"))
        self.assertIsNone(data["readings"]["UK"]["ms"])
        self.assertNotIn("India", data["readings"])
