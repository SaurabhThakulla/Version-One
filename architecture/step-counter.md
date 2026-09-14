# Step Counter Architecture

## Scope

The step counter is a mobile-only user experience. It is now one mode of the
Activity hub rather than a standalone destination, but nothing about how steps
themselves are counted or stored has changed. See `activity.md` for the hub and
for GPS runs and rides.

## Client Files

- `client-mobile/src/screens/HomeScreen/StepCounterScreen.tsx`
- `client-mobile/src/screens/activity/ActivityScreen.tsx`
- `client-mobile/src/services/health/StepTrackingService.ts`
- `client-mobile/src/services/health/stepTrackingState.ts`
- `client-mobile/src/services/health/stepHistory.ts`
- `client-mobile/src/components/MainShell.tsx`
- `client-mobile/src/screens/HomeScreen/HomeScreen.tsx`

## Server State

There is no server-owned step counter table or API route in the current server.
The feature is client-side in this repository. GPS activities, by contrast, are
server-owned (`gps_activities`).

## Navigation

Entry points now open `ActivityScreen`, which shows steps on its first mode:

- The Home steps card opens `ActivityScreen` with `initialMode: "steps"`.
- The quick-action "Activity" row opens `ActivityScreen`.

`StepCounterScreen` is still a registered route and still holds the full step
history, goal editing and range charts. It is reached from the hub's
"Step history and goal" action.

## Home Overview

`HomeScreen` reads step values from AsyncStorage using the same local date key
scheme and shows progress against the saved step goal. Unchanged.

## Diary Integration

`useStepCaloriesQuery` credits step calories to the food diary from the same
local store the step counter writes to. Unchanged.
