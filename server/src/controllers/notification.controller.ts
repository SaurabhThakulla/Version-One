import type { Request, Response } from "express";
import { and, eq, inArray } from "drizzle-orm";
import { Expo, type ExpoPushMessage } from "expo-server-sdk";
import { z } from "zod";

import { db } from "../db/index.js";
import { pushNotificationTokens } from "../db/schema.js";

const registerPushTokenSchema = z.object({
    token: z
        .string()
        .trim()
        .max(255)
        .refine((value) => Expo.isExpoPushToken(value), {
            message: "Invalid Expo push token",
        }),
    platform: z.enum(["android", "ios"]),
});

const unregisterPushTokenSchema = z.object({
    token: z.string().trim().max(255),
});

const broadcastNotificationSchema = z.object({
    title: z.string().trim().min(1).max(100),
    description: z.string().trim().min(1).max(240),
});

const expoAccessToken = process.env.EXPO_ACCESS_TOKEN?.trim();
const expo = new Expo(
    expoAccessToken ? { accessToken: expoAccessToken } : undefined
);

export async function registerPushNotificationToken(
    req: Request,
    res: Response
) {
    try {
        const userId = req.userId?.id;
        if (!userId) {
            return res.status(401).json({
                success: false,
                message: "Authentication required",
            });
        }

        const parsed = registerPushTokenSchema.safeParse(req.body);
        if (!parsed.success) {
            return res.status(400).json({
                success: false,
                message: parsed.error.issues[0]?.message ?? "Invalid push token",
            });
        }

        const now = new Date();
        await db
            .insert(pushNotificationTokens)
            .values({
                userId,
                expoPushToken: parsed.data.token,
                platform: parsed.data.platform,
                updatedAt: now,
            })
            .onConflictDoUpdate({
                target: pushNotificationTokens.expoPushToken,
                set: {
                    userId,
                    platform: parsed.data.platform,
                    updatedAt: now,
                },
            });

        return res.status(200).json({
            success: true,
            message: "Push notification device registered",
        });
    } catch (error) {
        console.error("Failed to register push notification token:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to register push notification device",
        });
    }
}

export async function unregisterPushNotificationToken(
    req: Request,
    res: Response
) {
    try {
        const userId = req.userId?.id;
        if (!userId) {
            return res.status(401).json({
                success: false,
                message: "Authentication required",
            });
        }

        const parsed = unregisterPushTokenSchema.safeParse(req.body);
        if (!parsed.success) {
            return res.status(400).json({
                success: false,
                message: "Invalid push token",
            });
        }

        await db
            .delete(pushNotificationTokens)
            .where(
                and(
                    eq(pushNotificationTokens.userId, userId),
                    eq(pushNotificationTokens.expoPushToken, parsed.data.token)
                )
            );

        return res.status(200).json({
            success: true,
            message: "Push notification device unregistered",
        });
    } catch (error) {
        console.error("Failed to unregister push notification token:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to unregister push notification device",
        });
    }
}

export async function broadcastPushNotification(
    req: Request,
    res: Response
) {
    try {
        const parsed = broadcastNotificationSchema.safeParse(req.body);
        if (!parsed.success) {
            return res.status(400).json({
                success: false,
                message:
                    parsed.error.issues[0]?.message ??
                    "Invalid notification details",
            });
        }

        const devices = await db
            .select({ token: pushNotificationTokens.expoPushToken })
            .from(pushNotificationTokens);

        const invalidTokens = devices
            .map(({ token }) => token)
            .filter((token) => !Expo.isExpoPushToken(token));
        const validTokens = devices
            .map(({ token }) => token)
            .filter(Expo.isExpoPushToken);

        const messages: ExpoPushMessage[] = validTokens.map((token) => ({
            to: token,
            title: parsed.data.title,
            body: parsed.data.description,
            sound: "default",
            priority: "high",
            channelId: "aura-updates",
            data: {
                type: "admin-broadcast",
            },
        }));

        let queued = 0;
        let failed = invalidTokens.length;
        const unregisteredTokens = new Set<string>(invalidTokens);

        for (const chunk of expo.chunkPushNotifications(messages)) {
            try {
                const tickets = await expo.sendPushNotificationsAsync(chunk);

                tickets.forEach((ticket, index) => {
                    const message = chunk[index];
                    const token =
                        message && typeof message.to === "string"
                            ? message.to
                            : null;

                    if (ticket.status === "ok") {
                        queued += 1;
                        return;
                    }

                    failed += 1;
                    if (
                        token &&
                        ticket.details?.error === "DeviceNotRegistered"
                    ) {
                        unregisteredTokens.add(token);
                    }
                });
            } catch (error) {
                failed += chunk.length;
                console.error("Failed to send Expo notification chunk:", error);
            }
        }

        if (unregisteredTokens.size > 0) {
            await db
                .delete(pushNotificationTokens)
                .where(
                    inArray(
                        pushNotificationTokens.expoPushToken,
                        [...unregisteredTokens]
                    )
                );
        }

        return res.status(200).json({
            success: true,
            message:
                validTokens.length === 0
                    ? "No registered devices are available yet"
                    : `Notification queued for ${queued} device${
                          queued === 1 ? "" : "s"
                      }`,
            result: {
                registeredDevices: devices.length,
                attempted: validTokens.length,
                queued,
                failed,
                removedInvalidTokens: unregisteredTokens.size,
            },
        });
    } catch (error) {
        console.error("Failed to broadcast push notification:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to send notification",
        });
    }
}
