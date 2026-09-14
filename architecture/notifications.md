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

## Opt-in and Registration

One switch drives both halves, and each writes its own flag:

| Flag | Meaning |
| --- | --- |
| `aura_reminder_enabled` | Daily local reminders are scheduled |
| `aura_push_updates_opt_in` | This device should hold a registered push token |

The device registers its Expo token with the server on launch and on foreground,
but only once a session exists — a token belongs to an account, and onboarding
runs before there is one. So `enableAllNotifications` records the intent
locally, and `syncAuraPushNotifications` completes the server half after login.

**Order matters here, and it is the whole reason this section exists.** The
opt-in flag is written *before* the server call, because it states what the user
chose, not what the server accepted. It used to be written after, so during
onboarding the unauthenticated register call answered 401, a silent catch
swallowed it, and the flag was never written — permanently, since the launch
sync consults that flag and returned before doing anything. One device out of
160 users was registered.

Both flags are read when deciding whether to register
(`shouldRegisterPushDevice`), so devices stranded by that bug — reminder flag
set, push flag missing — recover on their next launch instead of needing the
user to toggle the switch again. The push flag is backfilled only once a token
is genuinely registered, so this cannot record an opt-in the server never
accepted.

Registration failures are logged rather than swallowed. The silent catch is what
made the outage invisible.

## Local Reminders

Four fixed-time daily reminders (`DAILY_AURA_REMINDERS`) plus a weekly
re-engagement one, scheduled with `DAILY` triggers so they fire once a day at a
local time without the drift a repeating interval causes. They are re-armed on
launch and on foreground by `refreshAuraEngagementNotifications`, and any
individual reminder missing from the OS queue re-arms the whole set.

### Audibility

A reminder nobody hears has not happened. All three of these were previously
off at once — the Android channel was created with `sound: null` and
`enableVibrate: false`, and the notification content set `sound: false`, which
muted iOS independently. The reminders fired correctly and on time, in complete
silence, with no vibration and no badge. From the user's side that is
indistinguishable from notifications being broken. The push channel had always
been configured audibly; only the reminders were muted.

`AURA_REMINDER_ALERT` in `auraReminderSchedule.ts` holds these settings and is
asserted by tests.

### Channel versioning

**Android notification channels are immutable once created.** Importance, sound
and vibration belong to the user from that point on, and
`setNotificationChannelAsync` silently does nothing to a channel that already
exists. Corrected settings therefore only reach an existing install under a new
channel id — hence `aura-reminders-v3`, with the superseded ids in
`RETIRED_AURA_CHANNEL_IDS` deleted so Android settings stops listing a dead
duplicate. A test fails if the active id is ever set to a retired one.

## Clients

- Mobile notification helpers live under
  `client-mobile/src/services/notifications`.
- Dashboard/admin can trigger broadcast through the admin API surface.
