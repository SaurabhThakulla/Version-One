// The hydration feature was removed from the app. This table definition is
// retained so drizzle-kit does not generate a DROP for it and existing
// water_hydration rows survive. Nothing reads or writes it at runtime.
import { integer, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

import { users } from "./schema.js";

export const waterHydration = pgTable(
    "water_hydration",
    {
        id: uuid("hydration_id").primaryKey().defaultRandom(),
        userId: uuid("user_id")
            .references(() => users.id, { onDelete: "cascade" })
            .notNull(),
        entryDate: text("entry_date").notNull(),
        intakeMl: integer("intake_ml").notNull().default(0),
        goalMl: integer("goal_ml").notNull().default(0),
        createdAt: timestamp("created_at").notNull().defaultNow(),
        updatedAt: timestamp("updated_at").notNull().defaultNow(),
    },
    (table) => [
        uniqueIndex("water_hydration_user_day_idx").on(table.userId, table.entryDate),
    ]
);
