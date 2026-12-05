# Fleet frontend

React + Vite app for the fleet rental app. Backend: https://github.com/Afterlife24/fleet_backend

## Run locally

```bash
npm install --legacy-peer-deps
npm run dev                 # http://localhost:5173, sends /api to http://127.0.0.1:3000
```

Run the backend first. Another API address: `API_PROXY_TARGET=http://127.0.0.1:3001 npm run dev`.
Optional: copy `.env.example` to `.env` for the Mapbox token.

## Checks

`npm run typecheck`, `npm test`, `npm run build`, `npm run scan:bundle` (checks the built bundle for secrets).

## Deploy

`npm run build`, then host `dist/`. The app calls `/api/v1` on its own origin, so route `/api/*` to the backend
on the same domain (or let the backend serve `dist/` with `FRONTEND_DIR`).
