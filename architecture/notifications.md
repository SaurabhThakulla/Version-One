# Notifications Architecture

## Scope

Notifications cover mobile Expo push token registration and admin broadcast.

## Routes

- `POST /notifications/register`
- `DELETE /notifications/register`
- `POST /admin/notifications/broadcast`

## Server File

- `server/src/controllers/notification.controller.ts`

## Data

- `push_notification_tokens`

## Rules

- Mobile registers a valid Expo push token and platform.
- Unregister deletes the token for the authenticated user.
- Admin broadcast loads all registered devices, sends Expo push messages, and
  removes invalid or unregistered tokens.

## Clients

- Mobile notification helpers live under
  `client-mobile/src/services/notifications`.
- Dashboard/admin can trigger broadcast through the admin API surface.
