# HookGuard frontend

The frontend is a React single-page app built with Vite, React Router, Axios,
Tailwind CSS, Recharts, and Lucide icons. It uses the existing backend routes;
it does not add or emulate backend features.

## Requirements

- Node.js 20 or newer
- The HookGuard backend running on port 3000 with its MongoDB connection configured

## Setup

From `frontend/`:

```powershell
Copy-Item .env.example .env
npm install
npm run dev
```

By default, Vite serves the frontend on port 5173 and proxies `/api` requests to
`http://localhost:3000`. To use another backend address, set
`BACKEND_PROXY_URL` in `frontend/.env`. `VITE_API_URL` defaults to `/api`; keep
the same-origin proxy for local development because the backend does not
currently configure cross-origin browser access.

Start the backend separately from `backend/`:

```powershell
npm install
npm run dev
```

Configure the backend `.env` using `backend/.env.example` before starting it.
Do not put backend secrets in the frontend environment file; Vite exposes
`VITE_*` values to the browser.

## Scripts

```powershell
npm run dev
npm test
npm run build
npm run preview
```

## Authentication notes

The current backend returns a bearer JWT from login and does not issue
HttpOnly cookies. The frontend keeps the JWT in memory and attaches it to API
requests; it is not written to local storage or session storage. This reduces
persistence of the token but does not protect it from malicious JavaScript
running in the page. A page refresh signs the user out. Registration creates an
account but does not return a token, so the user is sent to sign in afterward.

## Pages

- Sign in and account registration
- Dashboard metrics derived from paginated backend totals and recent delivery
  records (the chart is based on the latest 100 records returned by the API)
- Endpoint list, details, create, update, enable/disable, and delete
- Event list, create, details, and manual delivery trigger
- Paginated delivery history with status/endpoint filters and sanitized
  attempt details

Delivery history and attempt views use the backend's sanitized fields. The
frontend does not display delivery payloads or response bodies.
