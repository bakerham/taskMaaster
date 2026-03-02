# Task Master Keep

Task Master Keep is a mobile-friendly task tracker with a medieval-themed UI.

## What changed

- Owners are now selected from a **Scribes** dropdown.
- Scribes are managed on the **Scribe** page.
- Data now persists in a real **SQLite database** (`taskmaster.db`) via an API server.

## Architecture

- Frontend: `index.html`, `styles.css`, `app.js`
- Backend API + static hosting: `server.py`
- Database: SQLite (`taskmaster.db`)

## Data persistence

Submitted data is saved to SQLite tables:
- `scribes`
- `tasks`
- `settings`

So your data survives page reloads and browser cache clears (as long as `taskmaster.db` remains on disk).

## Run locally (Windows PowerShell)

From the project folder (the one containing `server.py` and `index.html`):

```powershell
cd C:\path\to\taskMaaster
python .\server.py
```

Then open:
- `http://127.0.0.1:4173`

To test from your phone (same Wi-Fi), open:
- `http://<YOUR_PC_IPV4>:4173`

## API endpoints

- `GET /api/scribes`
- `POST /api/scribes`
- `DELETE /api/scribes/:id`
- `GET /api/tasks`
- `POST /api/tasks`
- `PUT /api/tasks/:id`
- `DELETE /api/tasks/:id`
- `GET /api/reminder`
- `POST /api/reminder`
- `GET /api/user`
- `POST /api/user`

## Notes

- If you remove a scribe that is used by tasks, existing tasks keep the stored owner text.
- If you want multi-user auth/cloud hosting next, we can move this SQLite API to Postgres + hosted backend.
