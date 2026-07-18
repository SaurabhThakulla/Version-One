# Profile Architecture

## Scope

Profiles expose current-user account data, public profile views, privacy state,
XP, level, streaks, weekly activity, and recent posts.

## Routes

- `GET /profile/me`
- `PATCH /profile/me`
- `PATCH /profile/me/privacy`
- `GET /profile/:userId`
- `POST /profile/avatar`, `POST /profile/banner`, `POST /profile/frame/equip`
  (see `profile-customization.md`)
- `POST /follows/:userId`, `DELETE /follows/:userId`
- `GET /follows/:userId/followers`, `GET /follows/:userId/following`

## Server File

- `server/src/controllers/profile.controller.ts`

## Data

- `users`
- `tasks`
- `user_streak_days`
- `user_streak_stats`
- `user_follows`
- `posts`
- `post_votes`

## Rules

- `/profile/me` refreshes membership role state before returning profile data.
- Username/email updates validate input and prevent duplicate email ownership.
- Privacy is stored in `users.is_private`.
- Public profile reads keep detailed stats limited when the target is private.
  Recent posts are additionally visible to admins, the owner, and users whom
  the private account follows; following a private account does not grant access.
- A streak day qualifies only when the user completes a task, completes a
  workout, and logs food on the same local calendar date.
- Profiles include follower/following counts and the viewer's follow status.
- Public/full profiles include activity, streaks, XP, level, and posts.
- Profile reads also include customization (avatar, banner, active frame); see
  `profile-customization.md`.

## Clients

- Mobile: `ProfileScreen`, `UserProfileScreen`, profile hooks.
- Dashboard: settings/profile surfaces.
