# Step Counter Architecture

## Scope

The step counter is a mobile-only user experience launched from the mobile quick
actions and route stack.

## Client Files

- `client-mobile/src/screens/HomeScreen/StepCounterScreen.tsx`
- `client-mobile/src/components/MainShell.tsx`
- `client-mobile/src/screens/HomeScreen/HomeScreen.tsx`

## Server State

There is no server-owned step counter table or API route in the current server.
The feature is client-side in this repository.

## Navigation

`MainShell` opens `StepCounterScreen` through quick actions. The screen is part
of the shared overlay stack in `AppNavigator`.

## Home Overview

`HomeScreen` reads step values from AsyncStorage using the same local date key
scheme and shows progress against the saved step goal.
