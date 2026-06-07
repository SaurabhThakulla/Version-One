# Step Counter Architecture

## Purpose

The step counter screen tracks daily movement, lets the user set a daily step goal, and turns step data into progress metrics.

## Current Scope

This PR is a safe first version of the step counter.

```txt
Current version
  ├── iOS: reads step history through Expo Pedometer date ranges
  ├── Android: tracks live steps while the screen is open
  ├── Stores goal locally in AsyncStorage
  ├── Stores cached step snapshots locally
  └── Shows clear fallback messages when full history is unavailable
```

## Important Android Limitation

Expo Pedometer cannot be used as the full source of truth for Android closed-app step history.

```txt
Android with Expo Pedometer
  ├── watchStepCount works for live updates while active
  ├── background updates are not delivered
  └── daily / weekly history needs a native health data source
```

For production Android step tracking, AURA should add a separate Health Connect integration.

```txt
Future branch
  feat/android-health-connect-steps
```

## Current Screen Flow

```txt
StepCounterScreen
  ├── Loads saved daily step goal from AsyncStorage
  ├── Checks pedometer availability
  ├── Requests step permission
  ├── Reads available step data
  ├── Uses AsyncStorage cache as fallback
  ├── Starts live step watcher while focused
  └── Cancels live watcher when unfocused
```

## Data Sources

### 1. Expo Pedometer

Used for:

```txt
- checking pedometer availability
- requesting step permission
- reading iOS step history
- watching live steps while the screen is active
```

### 2. AsyncStorage

Stored keys:

```txt
aura_step_goal
```

Stores the user's daily step goal.

```txt
aura_steps_YYYY-MM-DD
```

Stores cached daily step snapshots.

## Goal Flow

```txt
User opens screen
  ↓
Load goal from AsyncStorage
  ↓
If no saved goal exists, use 10,000
  ↓
User edits goal
  ↓
Validate goal between 1,000 and 50,000
  ↓
Save goal locally
  ↓
Recalculate progress, chart, and streak
```

## Focus Lifecycle

The watcher must only run while the screen is focused.

```txt
Screen focused
  ├── refresh step data
  └── start live watcher

Screen unfocused
  ├── cancel async startup
  └── remove active watcher
```

This avoids sensor listeners continuing after the user leaves the screen.

## Derived UI Metrics

The screen no longer uses hardcoded values.

```txt
progressPercent = todaySteps / stepGoal
caloriesBurned = steps * 0.045
distanceKm = steps * 0.0007
activeMinutes = steps / 110
activeStreak = consecutive days where steps >= goal
```

## Future Production Architecture

### iOS

```txt
iOS device step source
  ↓
Read daily / weekly step history
  ↓
Update AURA step screen
  ↓
Optionally sync daily summary to backend
```

### Android

```txt
Health Connect
  ↓
Read Steps records for today / week
  ↓
Update AURA step screen
  ↓
Sync daily summary to backend
```

### Backend Sync Later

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
Mobile step source
  ↓
Local cache
  ↓
POST daily step summary to backend
  ↓
Backend stores step_logs
  ↓
Reports / dashboard / AI health report use step history
```

## Testing Notes

Test on a real device.

```txt
- first launch with empty storage
- default goal should be 10,000
- save custom goal
- leave screen during loading
- reopen screen
- pull to refresh
- verify watcher stops after leaving screen
- verify Android message does not promise background history
```
