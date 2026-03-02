# Task Master Keep

Task Master Keep is a mobile-friendly task tracker (single-page web app) with a medieval-themed UI.

## What it does

- Track tasks with:
  - title
  - owner
  - status
  - due date
- View pending tasks grouped by:
  - owner
  - status
  - due date
- Configure a daily reminder + optional browser notifications
- Save basic user profile info (name, role, email, reminder note)

## Why this app is "static"

This app is static because it is built with plain HTML/CSS/JavaScript and does not require a server process to run.

- Files:
  - `index.html`
  - `styles.css`
  - `app.js`

That makes it simple to host anywhere (Netlify/Vercel/GitHub Pages/local web server).

## Does it save submitted information?

**Yes — it saves data in your browser using `localStorage`.**

The app persists:
- tasks
- reminder settings
- last reminder date
- user profile

Current localStorage keys:
- `taskmaster.tasks.v2`
- `taskmaster.reminder.v1`
- `taskmaster.lastReminderDate.v1`
- `taskmaster.user.v1`

### Important persistence caveats

Because storage is browser-local:
- data is saved on that device + browser profile
- data does **not** automatically sync to other devices
- clearing browser site data can remove saved items

If you want true cross-device persistence/account-based sync, you’ll need a backend/database (for example Supabase, Firebase, or a custom API).

## Run locally

```bash
python3 -m http.server 4173 --bind 0.0.0.0
```

Then open:
- on your computer: `http://127.0.0.1:4173`
- on your phone (same Wi-Fi): `http://<YOUR_COMPUTER_LAN_IP>:4173`

## Deploy options

Since it is static, deploy is simple:
- Netlify Drop
- Vercel
- GitHub Pages

Upload/deploy the project files as-is.

## Future upgrade: cloud sync

If you want, next step can be adding:
- authentication (email/social)
- hosted database
- API-backed task CRUD
- real push reminders/scheduled jobs

That would keep your data available across phone + desktop under one account.
