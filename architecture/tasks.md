# Tasks Architecture

## Scope

Tasks track user goals, completion state, XP changes, and streak updates.

## Routes

- `GET /tasks/get-tasks/:categoryId`
- `POST /tasks/add-task`
- `PUT /tasks/edit-task/:id`
- `PUT /tasks/update-task/:id`
- `DELETE /tasks/delete-task/:id`
- `POST /tasks/reset-daily`

## Server File

- `server/src/controllers/task.controller.ts`

## Data

- `tasks`
- `category`
- `streaks`
- `users`

## Rules

- Tasks are scoped to the authenticated user.
- Creating a task requires an owned category.
- Editing and deleting require ownership.
- Changing completion from false to true awards XP and updates streaks.
- Changing completion from true to false removes XP and resets current streak.
- Repeating the same status is idempotent and does not farm XP.
- `reset-daily` clears status only; it does not change XP or streak rows.

## Clients

- Mobile: `client-mobile/src/screens/HomeScreen/TaskScreen.tsx`
- Dashboard: `aura-dashboard/src/components/dashboard/pages/TasksPage.tsx`
