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

## Navigation

Guests enter public auth screens. Authenticated users enter `MainShell`.

Main tabs stay mounted to preserve scroll position and local form state:

- Home
- Posts
- Category
- Profile
- Shop

Overlay screens handle feature workflows such as diary, barcode scanner,
workouts, steps, hydration, tasks, and public user profiles.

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
