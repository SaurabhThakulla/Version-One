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

## Server File

- `server/src/controllers/profile.controller.ts`

## Data

- `users`
- `tasks`
- `streaks`
- `posts`
- `post_votes`

## Rules

- `/profile/me` refreshes membership role state before returning profile data.
- Username/email updates validate input and prevent duplicate email ownership.
- Privacy is stored in `users.is_private`.
- Public profile reads return limited data when the target profile is private
  and the viewer is not the owner.
- Public/full profiles include task activity, streaks, XP, level, and posts.
- Profile reads also include customization (avatar, banner, active frame); see
  `profile-customization.md`.

## Clients

- Mobile: `ProfileScreen`, `UserProfileScreen`, profile hooks.
- Dashboard: settings/profile surfaces.
