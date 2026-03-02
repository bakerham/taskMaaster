#!/usr/bin/env python3
import json
import os
import sqlite3
from datetime import datetime
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

DB_PATH = os.path.join(os.path.dirname(__file__), "taskmaster.db")


def get_conn():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    with get_conn() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS scribes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL UNIQUE,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS tasks (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                owner TEXT NOT NULL,
                status TEXT NOT NULL,
                due_date TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );
            """
        )


def json_response(handler, payload, status=200):
    raw = json.dumps(payload).encode("utf-8")
    handler.send_response(status)
    handler.send_header("Content-Type", "application/json")
    handler.send_header("Content-Length", str(len(raw)))
    handler.end_headers()
    handler.wfile.write(raw)


class AppHandler(SimpleHTTPRequestHandler):
    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/api/health":
            return json_response(self, {"ok": True})

        if path == "/api/scribes":
            with get_conn() as conn:
                rows = conn.execute("SELECT id, name FROM scribes ORDER BY name").fetchall()
            return json_response(self, [dict(row) for row in rows])

        if path == "/api/tasks":
            with get_conn() as conn:
                rows = conn.execute(
                    "SELECT id, title, owner, status, due_date AS dueDate FROM tasks ORDER BY due_date"
                ).fetchall()
            return json_response(self, [dict(row) for row in rows])

        if path == "/api/reminder":
            with get_conn() as conn:
                row = conn.execute("SELECT value FROM settings WHERE key='reminder_time'").fetchone()
            return json_response(self, {"time": row["value"] if row else None})

        if path == "/api/user":
            with get_conn() as conn:
                rows = conn.execute(
                    "SELECT key, value FROM settings WHERE key IN ('user_name','user_role','user_email','user_note')"
                ).fetchall()
            mapped = {row["key"]: row["value"] for row in rows}
            return json_response(
                self,
                {
                    "name": mapped.get("user_name", ""),
                    "role": mapped.get("user_role", ""),
                    "email": mapped.get("user_email", ""),
                    "note": mapped.get("user_note", ""),
                },
            )

        return super().do_GET()

    def do_POST(self):
        path = urlparse(self.path).path
        length = int(self.headers.get("Content-Length", 0))
        body = self.rfile.read(length) if length else b"{}"
        payload = json.loads(body.decode("utf-8") or "{}")

        if path == "/api/scribes":
            name = (payload.get("name") or "").strip()
            if not name:
                return json_response(self, {"error": "name is required"}, status=400)
            try:
                with get_conn() as conn:
                    conn.execute(
                        "INSERT INTO scribes(name, created_at) VALUES (?, ?)",
                        (name, datetime.utcnow().isoformat()),
                    )
            except sqlite3.IntegrityError:
                return json_response(self, {"error": "scribe already exists"}, status=409)
            return json_response(self, {"ok": True}, status=201)

        if path == "/api/tasks":
            required = ["title", "owner", "status", "dueDate"]
            if any(not (payload.get(k) or "").strip() for k in required):
                return json_response(self, {"error": "missing required fields"}, status=400)
            with get_conn() as conn:
                cur = conn.execute(
                    "INSERT INTO tasks(title, owner, status, due_date, created_at) VALUES (?, ?, ?, ?, ?)",
                    (
                        payload["title"].strip(),
                        payload["owner"].strip(),
                        payload["status"].strip(),
                        payload["dueDate"].strip(),
                        datetime.utcnow().isoformat(),
                    ),
                )
            return json_response(self, {"id": cur.lastrowid}, status=201)

        if path == "/api/reminder":
            time = (payload.get("time") or "").strip()
            if not time:
                return json_response(self, {"error": "time is required"}, status=400)
            with get_conn() as conn:
                conn.execute(
                    "INSERT INTO settings(key, value) VALUES ('reminder_time', ?) "
                    "ON CONFLICT(key) DO UPDATE SET value=excluded.value",
                    (time,),
                )
            return json_response(self, {"ok": True})

        if path == "/api/user":
            mapping = {
                "user_name": (payload.get("name") or "").strip(),
                "user_role": (payload.get("role") or "").strip(),
                "user_email": (payload.get("email") or "").strip(),
                "user_note": (payload.get("note") or "").strip(),
            }
            with get_conn() as conn:
                for key, value in mapping.items():
                    conn.execute(
                        "INSERT INTO settings(key, value) VALUES (?, ?) "
                        "ON CONFLICT(key) DO UPDATE SET value=excluded.value",
                        (key, value),
                    )
            return json_response(self, {"ok": True})

        return json_response(self, {"error": "not found"}, status=404)

    def do_PUT(self):
        path = urlparse(self.path).path
        if not path.startswith("/api/tasks/"):
            return json_response(self, {"error": "not found"}, status=404)
        task_id = path.split("/")[-1]
        length = int(self.headers.get("Content-Length", 0))
        payload = json.loads(self.rfile.read(length).decode("utf-8") or "{}")
        patch = {}
        if "owner" in payload:
            patch["owner"] = payload["owner"].strip()
        if "status" in payload:
            patch["status"] = payload["status"].strip()
        if not patch:
            return json_response(self, {"error": "empty patch"}, status=400)

        sets = ", ".join(f"{k}=?" for k in patch.keys())
        values = list(patch.values()) + [task_id]
        with get_conn() as conn:
            conn.execute(f"UPDATE tasks SET {sets} WHERE id=?", values)
        return json_response(self, {"ok": True})

    def do_DELETE(self):
        path = urlparse(self.path).path
        if path.startswith("/api/tasks/"):
            task_id = path.split("/")[-1]
            with get_conn() as conn:
                conn.execute("DELETE FROM tasks WHERE id=?", (task_id,))
            return json_response(self, {"ok": True})

        if path.startswith("/api/scribes/"):
            scribe_id = path.split("/")[-1]
            with get_conn() as conn:
                conn.execute("DELETE FROM scribes WHERE id=?", (scribe_id,))
            return json_response(self, {"ok": True})

        return json_response(self, {"error": "not found"}, status=404)


if __name__ == "__main__":
    init_db()
    server = ThreadingHTTPServer(("0.0.0.0", 4173), AppHandler)
    print("Serving Task Master on http://0.0.0.0:4173")
    server.serve_forever()
