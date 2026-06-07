# Step Counter Architecture

## Purpose

The step counter screen tracks the user's daily movement using the device pedometer, lets the user set a daily step goal, and converts the live step count into useful progress metrics.

## Current Flow

```txt
StepCounterScreen
  ├── Loads saved daily step goal from AsyncStorage
  ├── Checks pedometer availability
  ├── Requests Motion/Fitness permission
  ├── Reads last 7 days of step history from the device pedometer
  ├── Saves daily step snapshots in AsyncStorage as a fallback cache
  ├── Starts live step watching while the screen is focused
  └── Removes the live watcher when the screen is unfocused
```

## Data Sources

### 1. Device pedometer

The primary source is `Pedometer` from `expo-sensors`.

It is used for:

- checking device support
- requesting Motion/Fitness permission
- reading step counts for a date range
- watching live steps while the screen is open

### 2. AsyncStorage

AsyncStorage is used for lightweight local persistence.

Stored keys:

```txt
aura_step_goal
```

Stores the user's daily step goal.

```txt
aura_steps_YYYY-MM-DD
```

Stores cached step count snapshots for each day. This works as a fallback when the pedometer cannot be read immediately.

## Screen State

```txt
stepGoal
```

The active daily step goal. Default is `10,000`.

```txt
goalDraft
```

The editable input value before saving the goal.

```txt
todaySteps
```

The current step count for today.

```txt
weekData
```

Seven-day step data used for the weekly chart.

```txt
isAvailable
```

Whether the device supports pedometer data.

```txt
permissionGranted
```

Whether the user has granted Motion/Fitness permission.

```txt
statusMessage
```

User-facing message for unsupported devices, missing permission, or sync failure.

## Derived UI Metrics

The UI does not hardcode activity stats anymore. It derives them from `todaySteps`, `weekData`, and `stepGoal`.

```txt
progressPercent = todaySteps / stepGoal
```

Used by:

- circular progress ring
- progress bar
- percentage label

```txt
caloriesBurned = steps * 0.045
```

Estimated calories from steps.

```txt
distanceKm = steps * 0.0007
```

Estimated walking distance.

```txt
activeMinutes = steps / 110
```

Estimated active walking time.

```txt
activeStreak
```

Counts consecutive days, starting from today, where steps are greater than or equal to the active goal.

## Goal Update Flow

```txt
User edits daily goal
  ↓
User taps Save
  ↓
Goal is validated between 1,000 and 50,000
  ↓
Goal is saved to AsyncStorage
  ↓
Progress ring, stats, chart status, and streak recalculate
```

## Focus Lifecycle

The screen uses `useFocusEffect` so the live watcher runs only when the step counter screen is active.

```txt
Screen focused
  ├── load goal
  ├── refresh step data
  └── start live watcher

Screen unfocused
  └── remove live watcher
```

This avoids keeping unnecessary sensor listeners active when the user leaves the screen.

## Fallback Behavior

If the device does not support pedometer data:

```txt
Show status message
Use cached AsyncStorage values if available
```

If the user denies Motion/Fitness permission:

```txt
Show permission message
Use cached AsyncStorage values if available
```

If step sync fails:

```txt
Show retry message
Allow pull-to-refresh
```

## Important Testing Notes

This feature must be tested on a real device. Emulators may not provide real pedometer data.

Recommended test cases:

- first app open with no permission granted
- grant Motion/Fitness permission
- deny permission
- save a new daily goal
- leave and reopen the screen
- pull to refresh
- test on a real Android development build
- verify weekly chart updates from real pedometer data

## Future Backend Upgrade

Currently the step system is local-device based. Later, it can be upgraded to sync with the backend.

Possible future tables:

```txt
step_goals
  - id
  - user_id
  - daily_goal
  - created_at
  - updated_at

step_logs
  - id
  - user_id
  - date
  - steps
  - calories_estimate
  - distance_km_estimate
  - active_minutes_estimate
  - source
  - created_at
  - updated_at
```

Future sync flow:

```txt
Mobile pedometer
  ↓
Local step cache
  ↓
POST daily step summary to backend
  ↓
Backend stores step_logs
  ↓
Dashboard / reports / AI health report can use step history
```

For now, keeping the feature local avoids extra backend complexity while making the screen functional and real-time.
