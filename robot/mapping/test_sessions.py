import unittest
from .server import Hub, Journal, simulate
from .mock import Room


class Recovery(unittest.IsolatedAsyncioTestCase):
    async def test_restore(self):
        db = Journal(":memory:")
        hub = Hub(simulate(), db)
        hub.command(dict(action="start", id="example"))
        hub.publish(Room().scan(0, 0, 1))
        hub.command(dict(action="end", id="example"))
        other = Hub(simulate(), db)
        self.assertTrue(other.latest["status"]["stale"])
        self.assertEqual(other.latest["map"], hub.latest["map"])
        self.assertFalse(other.latest["session"]["active"])
        self.assertEqual(
            [e["type"] async for e in db.replay("example")],
            ["session", "map", "session"],
        )
        db.db.close()
