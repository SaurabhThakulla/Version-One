# System Health Architecture

## Scope

System health exposes a lightweight API status endpoint and a dashboard page for
admins to check server availability.

## Routes

- `GET /health`
- `GET /`

## Server File

- `server/src/server.ts`

## Dashboard File

- `aura-dashboard/src/components/dashboard/pages/DeploysPage.tsx`

## Response

`GET /health` returns:

- `success`
- `status`
- `uptimeSeconds`
- `timestamp`

## Rules

- `/health` is public.
- The dashboard Deploys/System page is admin-only at the client route level.
- Health is operational visibility only; it does not expose database or secret
  details.
