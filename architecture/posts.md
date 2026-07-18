# Posts Architecture

Private-account posts are visible only to the author, admins, and users whom
the private author follows. This predicate applies to feeds, voted-post lists,
workout post details, profile post lists, and voting.

## Scope

Posts power the community feed, user post lists, voting, moderation, and frozen
workout shares.

## Routes

- `GET /posts/get-posts?feed=all|following`
- `GET /posts/streak-stories`
- `GET /posts/my-posts`
- `POST /posts/add-post`
- `POST /posts/share-workout`
- `PATCH /posts/workout/:postId/caption`
- `GET /posts/:postId/workout-details`
- `PUT /posts/edit-post/:id`
- `PUT /posts/vote/:id`
- `DELETE /posts/delete-post/:id`
- `DELETE /admin/posts/:id`

## Server File

- `server/src/controllers/posts.controller.ts`
- `server/src/controllers/web/admin.controller.ts` for moderation delete

## Data

- `posts` (`post_type`, optional `workout_session_id`, and frozen
  `workout_snapshot` for workout posts)
- `post_votes`
- `users`
- `user_follows`
- `user_streak_stats`

## Rules

- Authenticated users can read the global feed.
- The following feed contains the current user's posts plus posts from followed users.
- Streak stories use the combined daily task + workout + food streak.
- Users can edit and delete only their own posts.
- Workout shares are built from an owned, completed server-side workout session
  with at least one completed set.
- A partial unique index on `workout_session_id` makes retries idempotent and
  prevents multiple posts for one workout session.
- Workout captions are optional and limited to 500 characters. Empty captions
  resolve to `Completed {workout title}.`; the `Workout` tag and snapshot metrics
  cannot be edited.
- Feed responses include only a compact workout summary. The expanded completed
  exercise/set log is loaded from the frozen snapshot on demand.
- Removing a workout session sets the post's session reference to null but does
  not remove its copied snapshot. Removing a workout post does not affect the
  workout session.
- Feed ordering uses a time-decayed score based on vote count and post age.
- Voting toggles the current user's vote.
- A vote updates post vote count and the post owner's XP.
- Admin moderation can delete any post.

## Clients

- Mobile: `PostsScreen`, profile post cards, `WorkoutBreakdownScreen`,
  `WorkoutShareModal`, and `WorkoutPostDetailsModal`.
- Dashboard: posts and my-posts pages; admin moderation.
