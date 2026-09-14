# Data Model Architecture

## Identity

- `users`: account, role, XP, level, privacy, social ids, login activity.
- `password_reset_otps`: OTP lifecycle for reset-password flow.

## Notifications

- `push_notification_tokens`: Expo token, user, platform, timestamps.

## Productivity

- `category`: user-owned task categories.
- `tasks`: user-owned tasks inside categories.
- `tasklogs`: task log records.
- `streaks`: legacy task streak state retained for compatibility.
- `user_streak_days`: dates where task, workout, and food requirements all qualify.
- `user_streak_stats`: summarized current/longest user streak.

## Community

- `posts`: user-owned community/workout posts and vote counts. Workout posts can
  reference a completed session and keep a frozen JSON workout snapshot.
- `post_votes`: user/post vote records.
- `user_follows`: directed follower/following relationships.

## Profile Customization

- `user_profile`: per-user avatar URL, banner URL, and equipped frame.
- `profile_frames`: frame catalog (name, image, coin price, active flag).
- `user_owned_frames`: owned frames, unique per `(user_id, frame_id)`.

## Hydration

- `water_hydration`: one water intake row per user/date.

## Workouts

- `muscle_groups`: hierarchical muscle reference data.
- `exercise_catalog`: reusable exercise catalog.
- `exercise_muscle_targets`: percentage targets per catalog exercise.
- `workout_splits`: user workout plans.
- `workout_exercises`: exercises inside a split.
- `workout_sets`: planned sets for an exercise.
- `workout_sessions`: active/completed/cancelled workout sessions.
- `workout_session_exercises`: performed exercise snapshots.
- `workout_session_sets`: performed set snapshots.
- `workout_muscle_impacts`: calculated muscle impact per completed session.
- `workout_daily_summaries`: aggregate daily workout totals.

## GPS Activities

- `gps_activities`: one completed run or ride. Distance, moving/elapsed time,
  calories, speeds, optional elevation, start/end coordinates, and the route as
  an encoded polyline with its bounding box. `client_mutation_id` is unique per
  user so a retried upload returns the stored row instead of duplicating it.
  There is no row for an activity in progress: that lives in the client's SQLite
  database until it is finished.
- `gps_activity_splits`: per-kilometre splits for one activity, unique per
  `(gps_activity_id, split_index)`.

Both tables have RLS enabled and privileges revoked from `anon`/`authenticated`.
They hold precise location histories, so they must never be reachable through
PostgREST with a project anon key.

## Row-Level Security

Every table in `public` has RLS enabled with no policies, and no privileges for
`anon` or `authenticated`. Migration `0081` swept the existing tables and
installed an event trigger that locks down any table created afterwards, so this
holds without anyone having to remember it. See `database-security.md`; verify
with `npm run audit:rls -w server`.

## Food And Nutrition

- `food_storage`: canonical foods and nutrient bases.
- `food_serving_options`: serving choices and gram weights.
- `food_diary`: user diary entries with nutrient snapshots.
- `custom_meals`: reusable user meals.
- `custom_meal_items`: foods inside custom meals.
- `user_nutrition_goals`: dated nutrition targets.
- `meal_scans`: AI meal scan history and parsed results.

## Shop And Membership

- `user_wallets`: current coin balance.
- `coin_transactions`: immutable coin ledger.
- `ad_reward_claims`: ad reward claim history and idempotency.
- `shop_banners`: banner catalog.
- `user_banners`: owned banners.
- `profile_frames` / `user_owned_frames`: frame catalog and ownership (see
  Profile Customization).
- `membership_plans`: plan catalog.
- `membership_orders`: cash/coin membership purchase attempts.
- `user_subscriptions`: active and historical subscription periods.
