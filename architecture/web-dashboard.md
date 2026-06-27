# Web Dashboard Architecture

## Purpose

`aura-dashboard/` is the Vite React dashboard for members and admins. It shares
the same Express API and PostgreSQL data model as the mobile app.

## Main Files

| Path | Responsibility |
| --- | --- |
| `aura-dashboard/src/contexts/AuthContext.tsx` | Login, token storage, profile refresh |
| `aura-dashboard/src/api/axios.ts` | Shared Axios client |
| `aura-dashboard/src/components/dashboard/MainDashboard.tsx` | Dashboard route table |
| `aura-dashboard/src/components/dashboard/Sidebar.tsx` | Role-specific navigation |
| `aura-dashboard/src/components/dashboard/pages/` | Route-level pages |

## Roles

- `freemium`: member dashboard with locked premium analytics.
- `premium`: member dashboard with premium analytics.
- `admin`: admin analytics, moderation, users, deploys, and settings.

The dashboard hides routes by role, but the server enforces roles.

## Route Groups

- Member pages: dashboard, categories, tasks, posts, my posts, nutrition,
  membership, settings.
- Admin pages: dashboard, nutrition moderation, posts moderation, users,
  deploys, settings.

## Auth Flow

1. Login posts credentials to `POST /login`.
2. The JWT and user record are stored in localStorage.
3. The shared Axios client attaches the token.
4. Startup and focus refresh `GET /profile/me`.
5. Any `401` clears local auth and returns the user to login.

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
| `/settings` | Profile and plan | Profile and plan | Profile, plan, broadcast |
