# Workouts Architecture

## Scope

Workout features cover muscle reference data, exercise catalog, user workout
splits, planned exercises/sets, active sessions, completed history, muscle
impact summaries, and profile summaries.

The mobile app runs workouts from a local copy of this data rather than from
these endpoints directly. How that copy is kept current, and how a workout
finished with no connection reaches the server, is in
[`offline-workouts.md`](offline-workouts.md).

## Route Groups

- `/workouts/muscles`
- `/workouts/exercises/catalog`
- `/workouts/exercises/catalog/version`
- `/workouts/exercises/catalog/:exerciseId/muscle-targets`
- `/workouts/splits`
- `/workouts/splits/:splitId/exercises`
- `/workouts/exercises/:exerciseId`
- `/workouts/exercises/:exerciseId/sets`
- `/workouts/sets/:setId`
- `/workouts/sessions`
- `/workouts/sessions/start`
- `/workouts/sessions/:sessionId`
- `/workouts/sessions/:sessionId/cancel`
- `/workouts/sessions/:sessionId/finish`
- `/workouts/muscle-summary`
- `/workouts/daily-summary`
- `/workouts/profile-summary`

## Server Files

- `server/src/controllers/workout/workout.controller.ts`
- `server/src/controllers/workout/muscles.controller.ts`
- `server/src/controllers/workout/catalog.controller.ts`
- `server/src/controllers/workout/splits.controller.ts`
- `server/src/controllers/workout/sessions.controller.ts`
- `server/src/controllers/workout/summaries.controller.ts`
- `server/src/controllers/workout/workout.service.ts`

## Data

- `muscle_groups`
- `exercise_catalog`
- `exercise_muscle_targets`
- `workout_splits`
- `workout_exercises`
- `workout_sets`
- `workout_sessions`
- `workout_session_exercises`
- `workout_session_sets`
- `workout_muscle_impacts`
- `workout_daily_summaries`

## Rules

- Catalog writes are admin-only.
- User splits, exercises, sets, and sessions are user-owned.
- A split's title and description are editable (`PUT /workouts/splits/:splitId`),
  offline like every other plan edit: the rename is written to the device and
  queued. Renaming a split the server has not been told about yet folds into that
  queued create rather than queueing an update against a device id.
- Starting a session requires an owned split.
- Finishing a session snapshots performed work, writes session exercises/sets,
  calculates totals, writes muscle impacts, and upserts daily summaries.
- Completed history includes `sharedPostId` when a workout has already been
  published to the feed.
- Completing a workout navigates to `WorkoutCompleteScreen` ("SESSION SEALED")
  with the session ID. That screen reads the session from the history cache the
  finish flow has already written, so it renders before any upload. It offers
  Share, View breakdown and Done, and is never a dead end.
- The breakdown screen and the completion screen compute streaks and personal
  records from the same `utils/workoutStats.ts`, so they cannot disagree.
- System sharing goes through the shared share sheet (see `sharing.md`); the
  in-app `Share to Feed` action remains separate.
- Feed workout metrics are recalculated on the server from completed sets and
  copied into the post; workout notes and unfinished sets are not shared.
- Deleting a completed session reverses daily summary totals.

## Clients

- Mobile: workout stack screens and workout query/mutation hooks.
- Dashboard: profile/dashboard stats consume workout summary data.
