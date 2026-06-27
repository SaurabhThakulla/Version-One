# Settings Architecture

## Scope

Settings covers dashboard account edits, plan display, activity summary, and
admin notification broadcast.

## Dashboard File

- `aura-dashboard/src/components/dashboard/pages/SettingsPage.tsx`

## Routes Used

- `GET /profile/me`
- `PATCH /profile/me`
- `POST /admin/notifications/broadcast`

## Rules

- All users can edit username and email.
- Profile updates are validated server-side.
- The current role, level, XP, task count, and streaks come from `/profile/me`.
- Admin users see the broadcast notification form.
- Broadcast notification submission uses the admin-only server route.

## Related Features

- `profile.md`
- `notifications.md`
- `admin.md`
