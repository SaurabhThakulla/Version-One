import { pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

import { users } from "./schema.js";

// Records client-supplied mutation ids so offline writes replayed by the mobile
// client are applied exactly once. Any endpoint that mutates state on behalf of
// an offline queue reserves the id here inside the same transaction as the write.
export const processedMutations = pgTable(
    "processed_mutations",
    {
        id: uuid("id").primaryKey().defaultRandom(),
        userId: uuid("user_id")
            .references(() => users.id, { onDelete: "cascade" })
            .notNull(),
        clientMutationId: text("client_mutation_id").notNull(),
        createdAt: timestamp("created_at").notNull().defaultNow(),
    },
    (table) => [
        uniqueIndex("processed_mutations_user_mutation_idx").on(
            table.userId,
            table.clientMutationId
        ),
    ]
);
