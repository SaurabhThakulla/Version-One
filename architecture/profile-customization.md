# Profile Customization Architecture

## Scope

Profile customization lets users set an avatar image, a banner image, and an
equipped profile frame (a cosmetic ring rendered around the avatar). Frames are a
coin-purchasable, admin-managed catalog. Avatar and banner images are uploaded to
Cloudinary. Author customization is embedded in profile reads and the posts feed.

## Routes

- `POST /profile/avatar`
- `POST /profile/banner`
- `POST /profile/frame/equip`
- `GET /shop/frames`
- `POST /shop/frames/:id/buy`
- `POST /admin/profile-frames`
- `PATCH /admin/profile-frames/:id`
- `DELETE /admin/profile-frames/:id`

## Server Files

- `server/src/controllers/profile.controller.ts`
- `server/src/controllers/shop/shop.controller.ts`
- `server/src/controllers/admin/profile-customization.controller.ts`
- `server/src/services/profile-customization.service.ts`
- `server/src/services/cloudinary.service.ts`

## Data

- `user_profile`: one row per user holding `avatar_url`, `banner_url`, and the
  equipped `active_frame_id`.
- `profile_frames`: frame catalog (`name`, `image_url`, `price_coins`, `is_active`).
- `user_owned_frames`: ownership records, unique per `(user_id, frame_id)`.
- `coin_transactions`: immutable coin ledger (`frame_purchase` type).
- `user_wallets`: current coin balance.

## Rules

- `user_profile` rows are upserted on first avatar/banner/frame write; a missing
  row reads as empty customization.
- Avatar and banner images are sent as base64 and uploaded with a signed
  Cloudinary request; only `jpeg`/`png`/`webp` are accepted. The upload routes
  parse JSON with a 10mb cap.
- Cloudinary requires `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and
  `CLOUDINARY_API_SECRET`; uploads return 503 when unconfigured.
- Free frames (`price_coins = 0`) are treated as owned and are granted on equip.
- Equipping a paid frame requires prior ownership; equipping with `null` removes
  the active frame.
- Purchase debits the wallet atomically with idempotency key
  `profile-frame:<frameId>` and records a `frame_purchase` ledger entry.
- `active_frame_id` uses `ON DELETE SET NULL`, so deleting a catalog frame clears
  it from every profile; ownership rows cascade-delete with the frame.
- The frame catalog is admin-managed; admin create/update accepts an uploaded
  `image` (png/webp) or a direct `imageUrl`.
- `/profile/me`, `/profile/:userId`, and `GET /posts/get-posts` embed author
  customization (avatar, banner, active frame).

## Clients

- Mobile screens: `ProfileScreen` (edit-profile modal: name/email, avatar/banner
  upload, frame equip), `UserProfileScreen`, `ShopScreen` (frame purchases),
  `PostsScreen` (author banner on each post).
- Mobile components: `AvatarWithFrame`, `ProfileBanner`, `ProfileCard`,
  `ImageUploadButton`, `PostCardWithAuthorBanner`.
- Mobile hooks: `useProfileFramesQuery`, `useUpdateProfileMutation`,
  `useUploadProfileAvatarMutation`, `useUploadProfileBannerMutation`,
  `useEquipProfileFrameMutation`, `useBuyProfileFrameMutation`.
