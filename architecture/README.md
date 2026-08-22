# Aura Architecture

This folder contains feature-level architecture notes for the Aura app.

Some historical notes reference a separately maintained `aura-dashboard`
project. That project is not a workspace in this repository; paths under that
name are documentation references only and are not part of this checkout.

The repository has two runtime pieces:

- `client-mobile/`: Expo React Native mobile app.
- `server/`: Express API, Drizzle ORM, PostgreSQL schema, and Swagger docs.

## System Map

```text
Expo mobile app
client-mobile/
       |
       | JSON REST over Bearer JWT
       v
                 Express API
                 server/src/server.ts
                       |
                       | Drizzle ORM
                       v
                  PostgreSQL
                  server/src/db/
```

## Feature Files

| File | Covers |
| --- | --- |
| `backend-api.md` | Express app structure, middleware, Swagger, rate limits |
| `mobile-app.md` | Mobile navigation, state, API hooks, quick actions |
| `home.md` | Mobile home overview and cross-feature summaries |
| `auth.md` | Signup, login, social auth, password reset |
| `profile.md` | Current profile, public profile, privacy, XP projection |
| `profile-customization.md` | Avatar, banner, profile frames, frame catalog |
| `settings.md` | Dashboard settings, profile edit, admin notification form |
| `categories.md` | User task categories |
| `tasks.md` | Tasks, completion, task reset, XP, streaks |
| `posts.md` | Community posts, feed scoring, voting, post ownership |
| `hydration.md` | Water intake, goals, daily hydration row lifecycle |
| `workouts.md` | Muscles, catalog, splits, sets, sessions, summaries |
| `offline-workouts.md` | Offline workout execution, local DB, media cache, sync queue |
| `food-database.md` | Food records, nutrients, serving options |
| `food-search.md` | Local search, Open Food Facts import, add-selected flow |
| `barcode.md` | Barcode scanner and packaged-food lookup |
| `food-diary.md` | Diary entries and nutrition summaries |
| `nutrition-goals.md` | Date-effective calorie and macro goals |
| `custom-meals.md` | Recipes/custom meals and diary logging |
| `food-admin.md` | Food verification and creator XP rewards |
| `meal-scan.md` | Premium AI meal scan, providers, usage limits |
| `usage-credits.md` | Paying coins for one more scan when the daily cap is spent |
| `shop.md` | Shop aggregate state |
| `coins-wallet.md` | Coin wallet and ledger |
| `ad-rewards.md` | Rewarded ads and AdMob SSV |
| `banners.md` | Banner catalog and purchases |
| `membership.md` | Membership plans, orders, subscriptions, premium role |
| `notifications.md` | Expo push token registration and admin broadcast |
| `admin.md` | Admin dashboard, moderation, user role management |
| `system-health.md` | Health endpoint and dashboard deploys/system page |
| `activity.md` | GPS runs and rides, activity hub, history, recording rules |
| `sharing.md` | Share sheet, share cards, and what may leave the app |
| `step-counter.md` | Client-only step counter surface |
| `data-model.md` | Database tables by domain |
| `database-security.md` | Row-level security, anon-key exposure, auto-RLS enforcement |

## Adding A Feature

1. Add or update Drizzle schema and migration.
2. Add validation near the feature controller or utility layer.
3. Add controller routes under `server/src/controllers`.
4. Add service code when behavior crosses routes or needs transactions.
5. Mount the router in `server/src/server.ts` with auth, role, and rate limits.
6. Add Swagger coverage in `server/src/swagger.ts`.
7. Add mobile API functions, query keys, query hooks, and mutation hooks.
8. Run server build and the relevant client typecheck.
