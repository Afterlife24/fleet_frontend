# Fleet frontend

React + Vite app for the fleet rental app. Backend: https://github.com/Afterlife24/fleet_backend

## Run locally

```bash
npm install --legacy-peer-deps
npm run dev                 # http://localhost:5173, sends /api to https://d3k6uopdq3bto4.cloudfront.net
```

By default the dev server uses the deployed backend. To use a local backend instead:
`API_PROXY_TARGET=http://127.0.0.1:3000 npm run dev`.
Optional: copy `.env.example` to `.env` for the Mapbox token.

## Checks

`npm run typecheck`, `npm test`, `npm run build`, `npm run scan:bundle` (checks the built bundle for secrets).

## Deploy

Live site: https://d3k6uopdq3bto4.cloudfront.net (S3 + CloudFront, `/api/*` routed to the Lambda API, ap-south-1).

Every push to `main` runs `.github/workflows/deploy.yml`: tests, build, upload to S3, CloudFront invalidation.
AWS access uses GitHub OIDC (role `fleet-frontend-github-deploy`), so no keys are stored in GitHub.
`infra/cloudfront.yml` defines the bucket and distribution; `infra/github-deploy-role.yml` defines the role.
The app calls `/api/v1` on its own origin, which CloudFront forwards to the backend.
