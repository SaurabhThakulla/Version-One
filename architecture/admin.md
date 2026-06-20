# Admin Architecture

## Scope

Admin features include dashboard aggregates, user management, post moderation,
food moderation, notification broadcast, and API health visibility.

## Routes

- `GET /dashboard/stats`
- `GET /admin/dashboard`
- `POST /admin/notifications/broadcast`
- `PATCH /admin/users/:id/role`
- `DELETE /admin/users/:id`
- `DELETE /admin/posts/:id`
- `POST /admin/profile-frames`, `PATCH /admin/profile-frames/:id`,
  `DELETE /admin/profile-frames/:id` (see `profile-customization.md`)
- `/foods/admin/*`
- `GET /health`

## Server Files

- `server/src/controllers/dashboard.controller.ts`
- `server/src/controllers/web/admin.controller.ts`
- `server/src/controllers/food/admin.controller.ts`
- `server/src/controllers/admin/profile-customization.controller.ts`
- `server/src/controllers/notification.controller.ts`
- `server/src/middleware/role.middleware.ts`

## Rules

- Admin routes require JWT auth plus live DB role of `admin`.
- Admin users cannot change their own admin role through the role endpoint.
- Admin users cannot delete their own account through the admin delete endpoint.
- Food moderation performs its own admin role check under `/foods/admin`.
- Dashboard stats return admin aggregates for admins and user stats for
  non-admin authenticated users.

## Client

Admin pages live in `aura-dashboard/src/components/dashboard/pages`.
