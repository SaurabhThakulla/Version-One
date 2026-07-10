# Posts Architecture

## Scope

Posts power the community feed, user post lists, voting, and moderation.

## Routes

- `GET /posts/get-posts?feed=all|following`
- `GET /posts/streak-stories`
- `GET /posts/my-posts`
- `POST /posts/add-post`
- `PUT /posts/edit-post/:id`
- `PUT /posts/vote/:id`
- `DELETE /posts/delete-post/:id`
- `DELETE /admin/posts/:id`

## Server File

- `server/src/controllers/posts.controller.ts`
- `server/src/controllers/web/admin.controller.ts` for moderation delete

## Data

- `posts`
- `post_votes`
- `users`
- `user_follows`
- `user_streak_stats`

## Rules

- Authenticated users can read the global feed.
- The following feed contains the current user's posts plus posts from followed users.
- Streak stories use the combined daily task + workout + food streak.
- Users can edit and delete only their own posts.
- Feed ordering uses a time-decayed score based on vote count and post age.
- Voting toggles the current user's vote.
- A vote updates post vote count and the post owner's XP.
- Admin moderation can delete any post.

## Clients

- Mobile: `PostsScreen`, profile post cards.
- Dashboard: posts and my-posts pages; admin moderation.
