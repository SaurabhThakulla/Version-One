import { and, eq, gt, lte } from "drizzle-orm";

import { db } from "../db/index.js";
import { users, userSubscriptions } from "../db/schema.js";

export const syncUserMembershipRole = async (userId: string) =>
    db.transaction(async (tx) => {
        const [user] = await tx
            .select({ role: users.role })
            .from(users)
            .where(eq(users.id, userId))
            .limit(1);

        if (!user || user.role === "admin") {
            return user?.role ?? null;
        }

        const now = new Date();

        await tx
            .update(userSubscriptions)
            .set({
                status: "expired",
                updatedAt: now,
            })
            .where(
                and(
                    eq(userSubscriptions.userId, userId),
                    eq(userSubscriptions.status, "active"),
                    lte(userSubscriptions.endsAt, now)
                )
            );

        const [activeSubscription] = await tx
            .select({ id: userSubscriptions.id })
            .from(userSubscriptions)
            .where(
                and(
                    eq(userSubscriptions.userId, userId),
                    eq(userSubscriptions.status, "active"),
                    lte(userSubscriptions.startsAt, now),
                    gt(userSubscriptions.endsAt, now)
                )
            )
            .limit(1);

        let nextRole = user.role;

        if (activeSubscription) {
            nextRole = "premium";
        } else if (user.role === "premium") {
            const [membershipHistory] = await tx
                .select({ id: userSubscriptions.id })
                .from(userSubscriptions)
                .where(eq(userSubscriptions.userId, userId))
                .limit(1);

            if (membershipHistory) {
                nextRole = "freemium";
            }
        }

        if (nextRole !== user.role) {
            await tx
                .update(users)
                .set({ role: nextRole })
                .where(eq(users.id, userId));
        }

        return nextRole;
    });
