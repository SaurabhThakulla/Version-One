# Aura Web Dashboard Architecture

## Purpose

`aura-dashboard` is the authenticated web client for Aura members and
administrators. It shares the Express API and PostgreSQL data model used by the
mobile application.

The dashboard supports three server-owned roles:

- `freemium`: core productivity, community, nutrition, and membership access.
- `premium`: freemium features plus unlocked dashboard analytics.
- `admin`: platform analytics, moderation, user management, and system health.

The client never grants a role to itself. The current role is refreshed from
`GET /profile/me`, and every administrative API is also protected by the server.

## Runtime Layout

```text
Browser
  React 19 + React Router + Vite
        |
        | Bearer JWT
        v
Express API
  authmiddleware
  requireAdmin (admin routes)
        |
        v
Drizzle ORM
        |
        v
PostgreSQL
```

## Frontend Structure

```text
src/
  api/
    axios.ts               shared Axios client and auth handling
    dashboardApi.ts        page-oriented dashboard API functions
    dashboardStatsApi.ts   overview statistics mapping
    adminDashboardApi.ts   admin overview mapping
  components/dashboard/
    MainDashboard.tsx      protected route table and responsive shell
    Sidebar.tsx            role-specific navigation
    DashboardContext.tsx   role projection from authenticated user
    DashboardView.tsx      admin/member overview composition
    pages/                  route-level feature pages
  contexts/
    AuthContext.tsx        login, token rehydration, profile refresh, logout
  pages/
    LoginPage.tsx
```

Page components call `dashboardApi.ts`; they do not create independent Axios
instances or read tokens directly. This keeps authentication, base URL, timeout,
and `401` behavior consistent.

## Authentication Flow

1. Login posts credentials to `POST /login`.
2. The JWT and minimal user record are stored in `localStorage`.
3. On application startup, the token is attached to Axios.
4. `GET /profile/me` validates the token and refreshes username, email, and role.
5. Any `401` clears local authentication and returns the user to login.

Storage keys:

- Token: `VITE_API_TOKEN_KEY`, default `auth_token`
- User: `auth_user`
- Auth cache version: `auth_version`

The API base URL is configured with `VITE_API_URL` and defaults to
`http://localhost:5000`.

Cached user data is versioned and refreshed from `/profile/me` on startup and
when the browser regains focus. This prevents an old cached role from controlling
the navigation after an account is promoted or a membership changes.

## Route Matrix

| Route | Freemium | Premium | Admin |
| --- | --- | --- | --- |
| `/dashboard` | Yes, premium chart locked | Yes | Yes |
| `/categories` | Own CRUD | Own CRUD | Redirected |
| `/tasks` | Own CRUD and completion | Own CRUD and completion | Redirected |
| `/posts` | Community voting | Community voting | Moderation/delete |
| `/my-posts` | Own CRUD | Own CRUD | Redirected |
| `/nutrition` | Diary and goals | Diary and goals | Food verification |
| `/membership` | Plans and coin purchase | Subscription details | Redirected |
| `/users` | Redirected | Redirected | Role management/delete |
| `/deploys` | Redirected | Redirected | API system health |
| `/settings` | Profile and plan | Profile and plan | Profile and activity |

`MainDashboard.tsx` provides client-side route guards for navigation and user
experience. These guards are not a security boundary.

## Server Security

Administrative routes use both:

1. `authmiddleware` to validate the JWT and set `req.userId`.
2. `requireAdmin` to load the current database role and require `admin`.

Protected admin endpoints:

```text
GET    /admin/dashboard
PATCH  /admin/users/:id/role
DELETE /admin/users/:id
DELETE /admin/posts/:id
```

Food moderation remains under `/foods/admin` and performs its own admin role
check. The server prevents administrators from deleting themselves or changing
their own role through the user-management screen.

## Feature Data Ownership

- Categories and tasks are user-owned. Normal CRUD endpoints always scope
  records to `req.userId`.
- Posts are user-owned for editing/deletion and globally readable to
  authenticated users. Votes are unique per user/post.
- Nutrition diary entries and goals are user-owned.
- Food records can be submitted by users and verified or rejected by admins.
- Membership state is synchronized by the membership service before profile
  data is returned.
- Membership cards display the configured cash price and Aura coin alternative.
  Cash checkout visibility follows `PAYMENT_CHECKOUT_ENABLED`.
- Admin overview data aggregates users, posts, streaks, and login activity.

## Active User Metrics

Successful signup and login requests update `users.last_login_at`.

- DAU counts users whose latest login is on the current UTC calendar day.
- MAU counts users whose latest login is within the rolling last 30 days.

These metrics begin accumulating after migration `0018` is applied. They measure
authenticated login activity, not anonymous visits or passive page views.

## Adding A Page

1. Add request/response types and API functions to `src/api/dashboardApi.ts`.
2. Add the route-level component under `src/components/dashboard/pages`.
3. Register the route in `MainDashboard.tsx`.
4. Add the navigation item to the correct role list in `Sidebar.tsx`.
5. Add a server route and role middleware when new privileged data is needed.
6. Run:

```bash
cd aura-dashboard
npm run lint
npm run build

cd ../server
npm run build
```

## Deployment Notes

- The web host must serve `index.html` as the fallback for React Router paths.
- Set `VITE_API_URL` to the deployed API origin before building.
- Restrict Express CORS to the deployed dashboard and mobile origins in
  production.
- JWT expiry is currently 60 minutes; expired sessions are cleared on the first
  authenticated request.
- The dashboard bundle should be split by route if its size grows materially.
