# Auth Architecture

## Scope

Authentication covers email/password signup and login, Google/Facebook social
login, browser-based Google OAuth for mobile deep links, and OTP password reset.

## Routes

- `POST /signup`
- `POST /login`
- `POST /auth/google`
- `GET /auth/google/start`
- `GET /auth/google/callback`
- `POST /auth/facebook`
- `POST /auth/forgot-password`
- `POST /auth/verify-otp`
- `POST /auth/reset-password`

## Server Files

- `server/src/controllers/auth.controller.ts`
- `server/src/controllers/auth-social.controller.ts`
- `server/src/controllers/auth-reset.controller.ts`
- `server/src/middleware/auth.middleware.ts`

## Data

- `users`
- `password_reset_otps`

## Flow

Email/password auth hashes passwords with bcrypt and issues a JWT. Social auth
verifies the provider token, finds or creates a user, links by provider id or
email, and issues the same app JWT.

Password reset creates a six-digit OTP, invalidates previous active OTPs for the
email, verifies the OTP, then issues a short-lived reset token for the final
password update.

## Client Storage

- Mobile stores token/user in Expo SecureStore.
- Dashboard stores token/user in localStorage and refreshes `/profile/me`.
