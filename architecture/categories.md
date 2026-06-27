# Categories Architecture

## Scope

Categories organize user tasks and provide the top-level grouping shown in the
mobile Category tab and dashboard Categories page.

## Routes

- `GET /categories/get-categories`
- `POST /categories/add-categories`
- `PUT /categories/update-categories/:id`
- `DELETE /categories/delete-categories/:id`

## Server File

- `server/src/controllers/category.controller.ts`

## Data

- `category`
- `tasks` through cascade delete when a category is removed

## Rules

- Categories are scoped to `req.userId.id`.
- Duplicate category titles are rejected per user.
- Updating and deleting a category requires ownership.
- Deleting a category cascades its tasks through the database relation.

## Clients

- Mobile: `client-mobile/src/screens/HomeScreen/CategoryScreen.tsx`
- Dashboard: `aura-dashboard/src/components/dashboard/pages/CategoriesPage.tsx`
