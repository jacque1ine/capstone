"""Append-only events, indexed for a fast reconnect after process restart."""

import asyncio
import json
import sqlite3
import time
import zlib
from pathlib import Path


class Journal:
    def __init__(self, path):
        Path(path).parent.mkdir(parents=True, exist_ok=True)
        self.db = sqlite3.connect(path)
        self.db.executescript("""
        PRAGMA journal_mode=WAL;
        PRAGMA synchronous=NORMAL;
        CREATE TABLE IF NOT EXISTS events (
            seq INTEGER PRIMARY KEY, session TEXT, kind TEXT, received REAL, payload BLOB);
        CREATE INDEX IF NOT EXISTS latest ON events(session,kind,seq);
        """)

    def save(self, session, event):
        payload = zlib.compress(json.dumps(event).encode(), 1)
        with self.db:
            self.db.execute(
                "INSERT INTO events VALUES(NULL,?,?,?,?)",
                (session, event["type"], time.time(), payload),
            )

    def latest(self):
        rows = self.db.execute("""SELECT payload FROM events WHERE seq IN
            (SELECT max(seq) FROM events WHERE session=
            (SELECT session FROM events ORDER BY seq DESC LIMIT 1) GROUP BY kind)
            ORDER BY seq""")
        return {
            e["type"]: e for e in (json.loads(zlib.decompress(row[0])) for row in rows)
        }

    async def replay(self, session):
        last = None
        rows = self.db.execute(
            "SELECT received,payload FROM events WHERE session=? ORDER BY seq",
            (session,),
        )
        for received, payload in rows:
            if last is not None:
                await asyncio.sleep(max(0, received - last))
            last = received
            yield json.loads(zlib.decompress(payload))
