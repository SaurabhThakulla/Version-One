# Activity Architecture

## Scope

GPS-tracked running and cycling, the shared Activity hub they live in, and the
activity history and sharing built on top of them. Steps are part of this
surface but remain client-only; see `step-counter.md`.

## Route Group

- `/activities` (list, create)
- `/activities/summary`
- `/activities/:activityId` (fetch, delete)

Mounted in `server/src/server.ts` behind the same chain as `/workouts`:
`authmiddleware`, `apiRateLimiter`, `activityRateLimiter`, `requirePaidAccess`,
`readRateLimiter`, `writeRateLimiter`.

## Server Files

- `server/src/db/activity.schema.ts`
- `server/src/controllers/activity/activity.controller.ts`
- `server/src/controllers/activity/activity.service.ts`
- `server/src/utils/activity.zod.ts`
- `server/drizzle/0080_long_azazel.sql`

## Data

- `gps_activities`
- `gps_activity_splits`

## Client Files

- `client-mobile/src/screens/activity/ActivityScreen.tsx` (hub)
- `client-mobile/src/screens/activity/ActivityTrackingScreen.tsx` (live)
- `client-mobile/src/screens/activity/ActivityCompleteScreen.tsx`
- `client-mobile/src/screens/activity/ActivityDetailScreen.tsx`
- `client-mobile/src/services/activity/` (maths, GPS filtering, permissions,
  recorder, achievements)
- `client-mobile/src/db/activityRecording.ts` (in-progress recording)
- `client-mobile/src/db/offlineActivity.ts` (finished, waiting to upload)
- `client-mobile/src/store/activityRecordingStore.ts`
- `client-mobile/src/components/map/` (vector map, raster fallback, route
  preview, projection, route geometry)

## Hub Layout

The STEPS / RUN / RIDE selector is navigation and nothing else. Each mode owns
the whole area below it:

- **STEPS** renders `StepCounterScreen` with `embedded`, which is the original
  step screen in full -- chart, range picker, calendar and goal editing -- with
  only its own safe area, back button and title suppressed because the hub
  already draws them. There is no second, smaller summary of steps anywhere.
- **RUN** and **RIDE** each show a live map centred on the current position, the
  start button below, and lifetime totals under that. The map draws no route of
  its own: it used to trace the most recent run or ride of the mode being viewed,
  which put a finished route on the map where it read as the user's present
  position. History is one tap away and is where a completed route belongs.

Activity history covers runs and rides only. Workouts have their own history and
are reached from the workout surface; duplicating them here made the same
session appear in two places with two different detail screens behind it.

## The Map

The activity map is MapLibre drawing vector tiles, styled to stay out of the
route's way: OpenFreeMap `positron` in light and `dark` in dark, both
overridable with `EXPO_PUBLIC_MAP_STYLE_URL` / `_DARK`. They need no API key and
have no SLA, so point them at a provider you have an agreement with before
serious traffic.

`RouteMap` is a facade, not the map. MapLibre is a native module and does not
exist inside Expo Go, so there:

- `RouteMap` falls back to `RouteMapRaster`, the hand-rolled OpenStreetMap raster
  map that predates it. The routes are the same; the map is worse. `expo start
  --go` therefore still runs, but judge the map itself from a dev or production
  build.
- The same fallback serves `hideTiles`, which asks for a route on a plain
  surface -- a vector map has a style to swap, not a basemap to hide.

Rotation and pitch are off. A route read against north is easier to match to the
world, and a tilted fitness map is decoration rather than information.

### Route Rendering

- A warm orange line over a light or dark casing, so it stays legible where it
  crosses parkland or a motorway on the base layer.
- **Pace gradient**: `buildPaceStops` walks the stored splits and emits
  `line-gradient` stops at each split midpoint, normalised against *this*
  activity's own fastest and slowest split. An absolute scale would paint every
  easy ride one colour. Falls back to a solid line when there is nothing to
  compare -- one split, or every split the same speed.
- **Split pins**: `buildSplitMarkers` snaps a numbered pin to the recorded point
  at each split boundary, thinned to at most twenty so a long ride stays
  readable. Boundaries only: the start and finish have their own markers.
- **Draw-on**: on the finish and detail screens the route reveals itself from
  start to finish over 1.5s, driven from elapsed time so it takes the same
  wall-clock time on any device. The camera frames the *whole* route first, so
  it settles once instead of zooming out behind the growing line.

The geometry behind all three lives in `components/map/routeGeometry.ts` --
pure functions, no MapLibre, covered by `__tests__/routeGeometry.test.mjs`.

### Camera

Three separate behaviours, deliberately not one function:

- Following the live position recentres **without** a zoom. It runs on every GPS
  fix, and re-setting zoom a second apart would drag the map back out from
  wherever the user had pinched, for the whole run.
- Framing a finished route fits its bounds once.
- The recentre control is an explicit ask, so it is the only one allowed to set
  a zoom. Under `followCurrent` it returns to the user, not to the whole route.

Any user pan or pinch sets `userControlled` and stands all of that down.

## Start Gate (Rewarded Ad)

Free (Starter) accounts can be required to watch one rewarded ad before each run
or ride. `GET /activities/start-gate` answers `{ enabled, requiresAd }`.

- **Switched off by default.** `ACTIVITY_AD_GATE_ENABLED` must be exactly
  `"true"`; every other value leaves the gate open, so deploying the feature
  changes nothing until someone turns it on. Read per request, so it can be
  pulled back without a client release -- which is the point of putting a
  monetisation lever on the server.
- **Paid members are never gated.** Ad-free is part of what a membership sells.
  The role check uses `users.role`, the same source the meal and text scan
  quotas gate on, so there is one server-side answer to "is this account
  paying" rather than two that can disagree.
- **It fails open, twice.** The endpoint returns an open gate if it throws, the
  client query returns an open gate if the request fails, and the screen starts
  the activity anyway if the build has no usable ad unit. A missed impression is
  a smaller problem than an app that will not record.

The ad itself is not verified server-side. AdMob SSV exists so the server can
trust an ad was watched before it moves coins; this grants a local action with
nothing to credit and nothing worth cheating for, so `useRewardedAd` skips the
signed session it would never verify.

Client: `useRewardedAd` (the AdMob lifecycle, shared with the shop's coin
button) and the start button in `ActivityScreen`.

## Recording Lifecycle

1. The hub checks location readiness without prompting. Permission is only ever
   requested from an explicit user action.
2. Starting an activity creates a row in `activity_recordings` and begins
   location updates: the background task when background permission was granted,
   otherwise a foreground watch.
3. Accepted fixes are buffered and flushed to `activity_samples` every 10
   samples or 15 seconds, whichever comes first. Every fix is never written
   individually — that is thousands of transactions over a long ride.
4. Pausing tears the location subscription down rather than ignoring its
   results, so a paused activity is not draining the battery.
5. Finishing simplifies the route, computes splits and elevation, queues the
   activity in `activity_uploads_local` + `sync_queue`, and only then deletes the
   local recording.
6. `useOfflineSync` uploads the queue. A `4xx` is discarded so it cannot block
   the queue; a network error stops the run so it retries later.

## Acquiring A Fix

Two failure modes look identical from the screen and are not:

- **No fixes at all.** The chip has not produced a position yet.
- **Fixes arriving, all rejected.** Indoors and between tall buildings accuracy
  is routinely worse than the 50 m recording threshold, so every fix is dropped
  as `poor_accuracy`.

The recorder therefore publishes a snapshot whenever *anything* arrives, not
only when a sample is accepted. `hasSignal` and `lastSeenPoint` track what the
OS delivered; `hasFix` and `lastPoint` track what made it into the route. The
map centres on the coarse position while the signal settles, and the overlay
says "Signal too weak to record (±N m)" rather than an indefinite "Waiting for a
GPS fix".

The background location task can also register successfully and then never fire
-- Expo Go cannot run it at all, and several Android OEMs kill it under battery
optimisation. Neither reports an error, so silence is the only signal:
`startBackgroundUpdates` refuses outright under Expo Go, and a watchdog starts
the foreground watch *alongside* the task if nothing has arrived after 8s.
Running both is safe; duplicate fixes are dropped by the stale-timestamp rule.

## GPS Rules

`services/activity/gpsFilter.ts` owns every rejection, and each one is counted
rather than silently dropped:

- Non-finite or out-of-range coordinates, and the `(0, 0)` pre-fix value.
- Accuracy worse than 50 m.
- Out-of-order or duplicate timestamps.
- Speeds above 12.5 m/s (run) or 30 m/s (ride) between consecutive fixes.
- Displacement under 3 m, which is stationary jitter rather than movement.
- Gaps longer than 60 s start a new route segment and credit no distance.

Simplification (Ramer-Douglas-Peucker) only ever removes recorded points. It
never interpolates, smooths or invents one, so the stored route remains a subset
of what the GPS actually reported.

## Derived Values

Average speed and pace are recomputed on the server from `distance_meters` and
`moving_seconds` rather than trusted from the client. Pace is null when there is
no distance or no moving time; clients omit the metric instead of printing zero.
Elevation is null when the device reported no usable altitude, which is a
different answer from a flat route.

## Permissions

`services/activity/locationPermissions.ts` resolves one of: `ready`,
`undetermined`, `denied` (with `canAskAgain`), `services_disabled`,
`unavailable`. Foreground is requested first; background is requested only after
foreground is granted, because both platforms require that order. A refused
background grant degrades to foreground-only recording and says so.

Location is only ever collected between the user pressing Start and pressing
Finish, plus the single fix the hub map needs to show where you are. Signing out
stops any running location task and deletes every recording, sample and queued
upload from the device.

A GPS acquisition is expensive -- seconds of radio time and battery -- so the
hub never starts one on its own. There are two paths, deliberately separated:

- `getDisplayLocation()` is what opening the hub uses. It reads a remembered fix
  (module-level, 5 minute TTL) or the OS's own cached one. Both are reads; the
  radio never spins. Opening the hub used to acquire a fresh high-accuracy fix
  every single time and re-frame the map for a position that had not changed.
- `getCurrentLocation()` acquires a real `BestForNavigation` fix, and runs only
  from an explicit ask: pull to refresh, or the map's recentre button (which is
  the user asking to be found). It updates the remembered fix.

The remembered fix is cleared when a recording finishes, since where the hub
last saw the user is where their run started. Neither call ever prompts: both
resolve to `null` without an existing grant. The accuracy is shown on the map
rather than left for the user to guess at, because a coarse network-derived fix
can be hundreds of metres out.

Map tiles are cached by MapLibre itself: every tile it fetches goes into an
ambient cache and repeat views are served from disk, so reopening the hub on
ground already seen costs no network. `RouteMapNative` raises that allowance to
96MB once per process.

## Sharing

Activity sharing uses the shared share sheet (`components/share/`). Route,
distance, duration, pace/speed, calories and elevation are offered; the start
coordinate is marked sensitive and starts unselected.
