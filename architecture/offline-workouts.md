# Offline-First Workouts

## Scope

How the mobile app browses the exercise catalog, starts an assigned workout,
logs sets, finishes, and later uploads the result — all without a connection.

Covers the local database, the exercise media cache, the sync queue and its
retry behaviour, idempotency, conflict handling, and catalog updates. The online
workout API itself is in [`workouts.md`](workouts.md); this file documents only
what makes it work offline.

## System Map

```text
                    PostgreSQL
                    exercise_catalog, workout_splits,
                    workout_sessions, processed_mutations
                          ^
                          | Drizzle
                          v
                    Express API
                    /workouts/exercises/catalog[/version]
                    /workouts/sessions/start
                    /workouts/sessions/:id/finish
                          ^
                          |  catalog + splits DOWN, completions UP
                          |  (only when there is a connection)
                          v
                    SQLite on device
                    aurax-offline.db
                          ^
                          |  every read, every write
                          v
                    Workout UI
                    SpiltsScreen, ExerciseScreen,
                    AddExerciseScreen, WorkoutCompleteScreen
```

The important property is that the UI never talks to the API directly for
anything a workout needs. It reads SQLite; a background pass keeps SQLite
current. A workout that is running does not know or care whether the phone has
signal.

## What Lives Where

### On the device (SQLite, `aurax-offline.db`)

| Table | Holds | Scope |
| --- | --- | --- |
| `exercise_catalog_local` | Every catalog exercise: id, slug, name, equipment, tracking type, description, instructions, GIF URL, targets | Shared — admin reference data, not per account |
| `exercise_muscle_targets_local` | Flattened targets, for "everything that works lats" | Shared |
| `catalog_sync_meta` | Local catalog version and high-water mark | Shared |
| `exercise_media_local` | Downloaded demo GIFs: local file URI, size, last access | Shared |
| `workout_splits_local` | The user's plans | Per user |
| `workout_split_exercises_local` | Exercises in each plan | Per user |
| `workout_split_sets_local` | Planned sets | Per user |
| `workout_plan_edits_local` | Plan edits waiting to upload, replayed oldest first | Per user |
| `workout_plan_ids_local` | The server id issued for each plan row created on the device | Per user |
| `workout_completions_local` | Finished workouts waiting to upload, with retry state | Per user |
| `sync_queue` | Generic upload queue (also food logs) | Per user |

The active workout — which sets are ticked, what was typed into each field —
lives in `activeWorkoutDraftStore`, an AsyncStorage document written on a 500 ms
debounce. It is a single small document per user rather than a table because it
is read and written whole, on every keystroke, and is discarded the moment the
workout finishes. Killing the app mid-workout and reopening it restores the
session from here.

### On the server (authoritative)

User accounts, workout assignments, workout history, muscle impacts, daily
summaries, streaks, XP, analytics, leaderboards, and the record of which client
mutations have been processed. Anything the device holds is a cache or a
pending write, never the source of truth.

## Why the Catalog Is a Table

It used to be one `AsyncStorage` document holding the whole catalog as JSON, so
`getExerciseById` parsed roughly two hundred exercises — on every navigation
that touched a workout screen. It is now rows with indexes, and
`exerciseCatalogLocal.ts` exposes the five questions the screens actually ask:

```text
getExerciseById()      getExercisesByCategory()   // category == equipment
getExerciseBySlug()    getExercisesByMuscle()     // primary or secondary
searchExercises()                                 // name + equipment, LIKE
```

None of these touch the network.

## Exercise Media

**Downloaded and cached, not bundled.** The catalog is ~200 exercises and the
admin upload path accepts GIFs up to 18 MB, so bundling would add a large
multiple of the app's own size for demos most users never open.

```text
Exercise
├── id
├── slug
├── name
├── workoutGif      -> Cloudinary URL (the source, and the update path)
└── exercise_media_local.localUri  -> file:// on the device (what plays offline)
```

Resolution order is local file, then Cloudinary. `useExerciseDemoSource` starts
from the remote URL so an online view never waits on a disk lookup, then swaps
to the cached file once found.

- **Prefetched:** the exercises in the user's own splits, after every catalog
  sync. Those are the ones they will open in a gym with no signal.
- **Cached on open:** an exercise whose detail view is opened. Opening one is a
  real signal the user means to train it.
- **Not cached on scroll:** list thumbnails read the cache but never fill it.
  The image component fetches the remote URL to draw the row anyway, so caching
  there would pull every visible GIF down a second time — two hundred extra
  downloads for a scroll through the catalog, on whatever connection the user is
  paying for.
- **Budget:** 220 MB, evicted least-recently-used. Eviction runs after a
  prefetch rather than after every download, because it reads the whole table.

Cloudinary stays the CDN and the update source; `exercise_catalog.workout_gif`
still stores the Cloudinary URL. A demo replaced upstream changes that URL, the
cached row no longer matches, and it is treated as a miss and re-fetched.

## Sync Lifecycle

### Downward — getting ready for offline

Runs on login (immediately), on app resume, and on reconnect — rate limited to
once every 15 minutes except on login, where a new account has nothing on disk.

```text
Signed in and online
        |
        v
  Catalog version check ----- unchanged -----> stop
        |
     changed
        v
  Fetch changed exercises (or all, see below)
        |
        v
  Fetch splits, replace local copy
        |
        v
  Download demo GIFs for the exercises those splits use
        |
        v
  Ready for offline use
```

Each step fails independently. A catalog refresh that cannot reach the server
does not stop the splits from being cached, and neither is undone by a GIF that
would not download — the device keeps whatever it already had.

The splits step is skipped while plan edits are pending, and its answer is
dropped if an edit was made during the request: it replaces the whole list.

### Upward — plan edits

Creating or editing a plan writes the plan tables and queues an edit in
`workout_plan_edits_local`. Before finished workouts are uploaded, the queue is
replayed one edit at a time, oldest first. An edit that fails holds back the ones
behind it until its backoff ends; an edit whose upload has started is never
merged into, so a newer value is queued separately.

New rows carry a `localplan_` id. The server's id is recorded in
`workout_plan_ids_local` when the create succeeds and used for uploads at once,
but the plan tables only switch to it when no workout is running, because the
active draft is keyed by the device ids. Screens holding an old id still resolve.

### Upward — getting a finished workout to the server

```text
Finish tapped
      |
      v
Write workout_completions_local + sync_queue   (status: pending)
      |
      v
Clear the active draft, show the completion screen
      |
      v
[connection returns / app resumes / app starts / "Sync now"]
      |
      v
POST /workouts/sessions/start   { startedAt, clientMutationId }
      |
      v
POST /workouts/sessions/:id/finish { clientMutationId, exercises[] }
      |
      v
Server confirms -> synced = 1, sync_queue row cleared
```

The completion is written to the device *before* any server work is attempted,
on every path — there is no online-only branch that could lose a workout if the
request failed halfway.

## What a Completion Record Contains

Not `workoutCompleted = true`. The queued payload carries the workout as
performed, so the server can reconstruct it whatever has happened to the plan
since:

```text
workout_completions_local
├── clientMutationId          (device-generated, the idempotency key)
├── userId, splitId
├── serverSessionId           (once the server has issued one)
├── payloadJson
│   ├── startedAt, finishedAt, durationMinutes, localDate
│   ├── completedSetIds[]     (legacy path, still sent)
│   └── exercises[]
│       ├── workoutExerciseId, exerciseCatalogId, nameSnapshot, orderIndex
│       └── sets[] { setNumber, reps, weight, distanceKm, durationMinutes, isCompleted }
├── synced
├── attemptCount, lastAttemptAt, nextAttemptAt, lastError
└── createdAt, updatedAt
```

`exercises[]` is preferred by the server over `completedSetIds`. The older path
asks the server to read the reps back off the split at upload time, which
describes the wrong workout if the split was edited while the upload waited, and
nothing at all if it was deleted.

## The Six-Hour Rule

A workout lives on the device until someone taps finish. Someone who starts one
and never comes back used to leave it open forever: the workout bubble stayed on
screen, the sets they did log were never counted, and the server-side session
sat `active` indefinitely.

Both sides now close out after six hours, and they do different things because
they hold different data.

**On the device — auto-finish.** The draft holds the real logged sets, so it is
finished for the user with exactly what was ticked, and queued like any other
completion. Discarding would throw away work that exists nowhere else. The
recorded duration is capped at two hours: a session left open overnight did not
last fourteen, and reporting that would skew every duration average on the
profile. A draft with nothing ticked is cleared rather than queued — there is no
workout there, only an abandoned screen. Checked on launch, on foreground, and
on a five-minute timer (`useAutoFinishWorkout`).

**On the server — cancel, not complete.** A session's exercises and sets are
written only inside the finish transaction, so one that never finished has no
work recorded against it at all. Marking it `completed` would put an empty
workout in history and count it toward session totals, streaks and XP —
inventing a workout to tidy up a bookkeeping problem. It is `cancelled` instead
(`cancelStaleWorkoutSessions`), and if its split was a one-time "Empty Workout"
plan, that split is deleted with it.

There is no scheduler in this service, so the reap runs lazily at the top of
`GET /sessions`, `GET /sessions/history` and `POST /sessions/start` — the moments
a user's stale sessions actually matter, and starting a new workout clears out an
old stuck one.

### Why cancelling is safe for a queued upload

Cancelling a session the device is still trying to finish would strand the
upload, so two things guard it:

- **A 409 no longer discards the workout.** The server answers a genuine replay
  with `200 { replayed: true }`, so a 409 means the session is gone *and* this
  upload was not what completed it. The client clears the dead session id, keeps
  the completion queued, and lets the backoff retry it.
- **Start-replay skips cancelled sessions.** The retry re-uses its
  `clientMutationId`, so the idempotent start would otherwise hand back the very
  session that was just reaped and 409 forever. Cancelled sessions are excluded
  from that lookup, so the retry opens a fresh one.

The net effect: a workout finished offline, reaped on the server after six
hours, and uploaded a week later still lands — in a new session, dated to when it
actually happened.

## Idempotency

The client generates a `clientMutationId` per completion and sends it with both
requests. The server records claimed ids in `processed_mutations`, unique on
`(user_id, client_mutation_id)`, claimed **inside the same transaction as the
write** so a failed write rolls the reservation back.

```text
POST /workouts/sessions/:id/finish  { clientMutationId: "workout_1737..." }

Request 1 -> claim succeeds -> workout recorded        -> 200
Request 2 -> claim fails, session completed -> existing -> 200 { replayed: true }
```

Two uploads of the same workout can never produce two history rows.

Session *start* is idempotent too, under a `start:`-prefixed id. Without it, an
app killed between a successful start and its finish would open a second session
on retry and leave the first active forever.

Creating a split, exercise or set is idempotent as well. The app sends the row's
`localplan_` id as `clientMutationId`, and the claim's own id becomes the new
row's id, so a retry finds the row the first attempt made and returns it with
`200 { replayed: true }`. If that row was deleted since, the retry gets a 404 and
the app drops the create. Requests without an id always create a row.

## Conflict Handling

**A completed workout is an immutable event.** It is never merged or
overwritten; a replayed `clientMutationId` returns the record that already
exists. There is no last-write-wins anywhere near workout history.

**Mutable data is server-versioned, not merged.** The catalog is replaced from
the server's version fingerprint. Splits are replaced wholesale per user on each
refresh — the server's answer is the complete set, so a split deleted on another
device has to disappear locally, and merging would keep it forever.

**Stale references unlink rather than reject.** A queued workout can reach the
server days later, by which time its `workoutExerciseId` may point at a deleted
exercise or its `exerciseCatalogId` at a retired one. Both are dropped to `null`
and the session is recorded from its own name and set snapshots. Rejecting would
discard sets the user really did, which exist nowhere else. An id belonging to
another user fails the same ownership lookup and is dropped the same way, so
this cannot attach a session to someone else's row.

## Offline Dating

A workout finished on Monday with no signal and uploaded on Wednesday must count
for Monday. The server derives the activity date, the streak and the daily
summary from `workout_sessions.started_at`, so the upload sends the real start
time — and the server clamps it:

- never later than now (a device whose clock runs fast cannot pre-earn a streak)
- never more than **14 days** back (long enough for a trip with no signal, short
  enough that a deliberately wrong clock cannot manufacture a month of streak)
- anything unparseable falls back to now

`resolveOfflineStartedAt` in `server/src/utils/offline-workout.ts` is the only
place a client's clock influences a reward, and is covered by
`server/tests/offline-workout.test.ts`.

## Retry Behaviour

Failed uploads back off, per item:

```text
attempt 1 -> immediately     (a connection that just came back is the common case)
attempt 2 -> 2s
attempt 3 -> 5s
attempt 4 -> 15s
attempt 5 -> 30s
attempt 6 -> 60s
attempt 7+ -> 300s           (repeats; never gives up)
```

`nextAttemptAt` is stored on the row, and the uploader reads only items whose
backoff has elapsed. The schedule stops growing rather than escalating forever —
a queue that gave up would silently drop the user's workout.

A permanent client error (4xx other than 429) discards the item instead of
retrying it: it will be rejected identically forever, and retrying it would
block everything queued behind it. A network error stops the run, leaving the
rest queued.

Triggers: app start, app resume, offline→online transition, finishing a workout
while online, and the manual "Sync now" in settings.

Logic lives in `client-mobile/src/services/workout/syncBackoff.ts` and is
covered by `syncBackoff.test.mjs`.

## Network Detection

NetInfo feeds TanStack Query's `onlineManager`, and "online" means
`isConnected === true && isInternetReachable !== false` — an interface with no
route out does not count. The third state, *online but the request failed*, is
handled by the retry layer rather than by the connectivity flag: it shows as a
queued item with `attemptCount > 0`, which the settings list labels "Retrying"
rather than "Waiting to upload".

## Sync Status UI

The app never claims a workout is synced on its own authority. A completion that
has not been uploaded is displayed under a device-issued session id prefixed
`offline_`; once the server accepts it, the real session replaces it. That id is
the only evidence "synced" rests on.

| State | Completion screen says |
| --- | --- |
| Server has it | Saved to your account |
| Uploading | Saved on this device · Uploading now… |
| No connection | Saved offline · It will upload on its own when you are back online |
| Online, not through yet | Saved on this device · Waiting to upload |
| Failed at least once | Saved on this device · Upload did not go through yet. Aura will keep trying |

Settings → Offline mode lists every pending item across workouts and meals,
with a manual sync.

## Catalog Updates

The server exposes a fingerprint built from the newest `updated_at` and the row
count:

```text
GET /workouts/exercises/catalog/version
    -> { version: "1788186973305-214", itemCount: 214, updatedAt: "..." }
```

An edit moves the timestamp; an insert or delete moves the count. Editing an
exercise's muscle targets touches the parent's `updated_at` explicitly, so
retargeting is picked up too.

```text
localVersion == serverVersion && localCount == serverCount
        |
       yes -> download nothing
        |
        no
        v
GET /workouts/exercises/catalog?since=<syncedThrough>   (incremental)
        |
        v
Upsert rows, record the new version
```

**Deletions force a full refetch.** A changed-since query cannot express one — a
removed row simply stops appearing. Holding *more* rows than the server reports
is the signal, and the client answers it by clearing and rebuilding. Backed by
`exercise_catalog_updated_at_idx` (migration `0084`), without which the
changed-since query is a sequential scan on every app start.

## Security

- No credentials, service-role keys or Cloudinary secrets are in the app. Media
  is fetched from public Cloudinary URLs; every API call is a user Bearer token.
- The local database is user-controlled and is treated as untrusted input.
  Uploaded completions are validated by Zod, ownership-checked per user, and
  their claimed start times clamped. Calories, muscle impacts, daily summaries,
  streaks and XP are all computed server-side from the validated payload — never
  taken from the device.
- `processed_mutations` is scoped per user, so one account's mutation id cannot
  suppress or replay another's.

## Tests

Pure logic is covered by unit tests (`syncBackoff`, `workoutCompletion`,
`offline-workout`). The bugs in this area did not live there — they lived inside
the finish transaction — so `server/tests/workout-finish.integration.test.ts`
drives the real routers against a real PostgreSQL and asserts on the rows that
come out: that a finished workout produces muscle impacts with non-zero volume,
that the legacy `completedSetIds`-only path does not, and that the six-hour reap
closes stale sessions without touching live ones.

It runs only against a `DATABASE_URL` in `.env.local-test` that points at
localhost, and skips otherwise. The repository's default `DATABASE_URL` is
production, and this test writes.

```bash
npm test
```

## Files

### Mobile

- `src/db/sqlite.ts` — schema, indexes, column migrations
- `src/db/exerciseCatalogLocal.ts` — catalog rows and the five accessors
- `src/db/workoutSplitsLocal.ts` — plans, exercises, planned sets
- `src/db/offlineWorkout.ts` — completion queue, retry bookkeeping, sync signals
- `src/services/workout/workoutCatalogSync.ts` — versioned catalog + splits + media pass
- `src/services/workout/exerciseMediaCache.ts` — GIF download, LRU eviction
- `src/services/workout/syncBackoff.ts` — retry schedule (pure, tested)
- `src/services/workout/workoutCompletion.ts` — shared completion builder (pure, tested)
- `src/services/workout/autoFinishWorkout.ts` — six-hour device-side auto-finish
- `src/hooks/useAutoFinishWorkout.ts` — when the auto-finish check runs
- `src/hooks/useOfflineWorkoutData.ts` — when the downward sync runs
- `src/hooks/useOfflineSync.ts` — the uploader
- `src/hooks/useExerciseDemoSource.ts` — local-first demo resolution
- `src/hooks/useWorkoutSyncStatus.ts` — honest sync state for the UI
- `src/components/workout/ExerciseDemoImage.tsx` — offline-capable demo image
- `src/store/activeWorkoutDraftStore.ts` — active workout, survives app kill

### Server

- `src/controllers/workout/catalog.controller.ts` — version + incremental catalog
- `src/controllers/workout/sessions.controller.ts` — idempotent start and finish
- `src/controllers/workout/workout.service.ts` — `buildFinishExercises`, stale-reference unlinking
- `src/utils/offline-workout.ts` — backdate clamp, stale-session window
- `src/utils/idempotency.ts` — `claimMutation`
- `src/db/mutations.schema.ts` — `processed_mutations`
- `drizzle/0084_exercise_catalog_updated_at_idx.sql`
