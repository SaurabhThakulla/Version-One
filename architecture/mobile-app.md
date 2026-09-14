# Mobile App Architecture

## Purpose

`client-mobile/` is the Expo React Native client. It is the primary user app for
auth, tasks, posts, workouts, nutrition, hydration, shop, notifications, and
profile.

## Main Files

| Path | Responsibility |
| --- | --- |
| `client-mobile/src/components/AppNavigator.tsx` | Authenticated and public stack routing |
| `client-mobile/src/components/MainShell.tsx` | Main tab shell and quick actions |
| `client-mobile/src/api/axios.ts` | Shared Axios client with Bearer token injection |
| `client-mobile/src/store/authStore.ts` | SecureStore-backed token and user state |
| `client-mobile/src/lib/queryClient.ts` | React Query defaults and focus handling |
| `client-mobile/src/hooks/queries/` | Feature read hooks |
| `client-mobile/src/hooks/mutations/` | Feature write hooks |
| `client-mobile/src/screens/` | Screen-level feature UI |

## Native Modules And Expo Go

Several features need native code and therefore do not run inside Expo Go. Each
one degrades rather than crashing, so `expo start --go` stays a usable
development loop for everything else:

| Module | Behaviour in Expo Go |
| --- | --- |
| `@maplibre/maplibre-react-native` | `RouteMap` falls back to a raster tile map |
| `expo-camera`, `react-native-health-connect` | Permission screens explain the limit instead of offering a button that cannot work (`utils/runtimeEnvironment.ts`) |

**Adding one of these means everyone rebuilds the development client**
(`npm run build:dev:android`, or the matching EAS profile). A JS-only reload
will not pick up a new native module.

## Edge To Edge And Docked Bars

`edgeToEdgeEnabled` is on, so Android draws the app underneath its own
navigation bar. Anything **docked** to the bottom of a screen -- an action bar,
capture controls, a bottom sheet -- must carry that inset itself with
`useBottomSafeInset()` from `utils/safeArea.ts`, or Android renders its back and
home controls straight over the app's buttons.

`SafeAreaView edges={["top", "left", "right"]}` is the norm here precisely
because the bottom is handled per-element. Scrolling content clears the bar
through its own `paddingBottom` (`spacing.giant`, 48, matches the helper's
Android floor); only docked elements need the hook.

## Navigation

Guests enter public auth screens. Authenticated users enter `MainShell`.

Main tabs stay mounted to preserve scroll position and local form state:

- Home
- Posts
- Category
- Profile
- Shop

Overlay screens handle feature workflows such as diary, barcode scanner,
workouts, activity (steps, runs and rides), hydration, tasks, and public user
profiles.

Two overlay screens disable the back gesture on purpose: `ActivityTrackingScreen`
(a swipe must not be able to abandon a run in progress, so leaving goes through
its own discard confirmation) and the two completion screens (the screen behind
them is the session that has just finished).

## API Flow

```text
Screen
  -> query or mutation hook
  -> feature API module
  -> shared Axios client
  -> Express API
```

Axios reads the JWT from `authStore` and clears auth state on `401`.

## State

- Server state: React Query.
- Auth state: Zustand + Expo SecureStore.
- Theme state: Zustand theme store.
- Feature-local UI state: screen/component state.

The mobile app does not calculate trusted balances, roles, XP rewards, diary
nutrition, or membership state. It submits intent and renders server responses.
