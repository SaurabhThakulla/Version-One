import { and, asc, eq, inArray, sql } from "drizzle-orm";

import { db } from "../db/index.js";
import {
    coinTransactions,
    profileFrames,
    shopBanners,
    userBanners,
    userOwnedFrames,
    userProfile,
    users,
    userWallets,
} from "../db/schema.js";
import { syncUserMembershipRole } from "./membership.service.js";
import { destroyCloudinaryImage } from "./cloudinary.service.js";

type UserRole = typeof users.$inferSelect.role;

export type ProfileCatalogItem = {
    id: string;
    name: string;
    imageUrl: string;
    priceCoins: number;
};

export type ProfileCustomization = {
    avatarUrl: string | null;
    bannerUrl: string | null;
    activeFrame: ProfileCatalogItem | null;
};

export type ProfileShopItem = ProfileCatalogItem & {
    owned: boolean;
};

export class ProfileCustomizationError extends Error {
    constructor(message: string, readonly statusCode: number) {
        super(message);
    }
}

export const emptyProfileCustomization = (): ProfileCustomization => ({
    avatarUrl: null,
    bannerUrl: null,
    activeFrame: null,
});

const toCatalogItem = (
    id: string | null,
    name: string | null,
    imageUrl: string | null,
    priceCoins: number | null
): ProfileCatalogItem | null => {
    if (!id || !name || !imageUrl) {
        return null;
    }

    return {
        id,
        name,
        imageUrl,
        priceCoins: priceCoins ?? 0,
    };
};

const mapFrameShopItem = (
    item: typeof profileFrames.$inferSelect,
    ownedIds: Set<string>
): ProfileShopItem => {
    return {
        id: item.id,
        name: item.name,
        imageUrl: item.imageUrl,
        priceCoins: item.priceCoins,
        owned: ownedIds.has(item.id) || item.priceCoins === 0,
    };
};

export const getProfileCustomization = async (
    userId: string
): Promise<ProfileCustomization> => {
    const [row] = await db
        .select({
            avatarUrl: userProfile.avatarUrl,
            bannerUrl: userProfile.bannerUrl,
            frameId: profileFrames.id,
            frameName: profileFrames.name,
            frameImageUrl: profileFrames.imageUrl,
            framePriceCoins: profileFrames.priceCoins,
        })
        .from(userProfile)
        .leftJoin(profileFrames, eq(userProfile.activeFrameId, profileFrames.id))
        .where(eq(userProfile.userId, userId))
        .limit(1);

    if (!row) {
        return emptyProfileCustomization();
    }

    return {
        avatarUrl: row.avatarUrl,
        bannerUrl: row.bannerUrl,
        activeFrame: toCatalogItem(
            row.frameId,
            row.frameName,
            row.frameImageUrl,
            row.framePriceCoins
        ),
    };
};

export const getProfileCustomizationsForUsers = async (userIds: string[]) => {
    const uniqueUserIds = [...new Set(userIds)].filter(Boolean);
    const customizations = new Map<string, ProfileCustomization>();

    if (uniqueUserIds.length === 0) {
        return customizations;
    }

    const rows = await db
        .select({
            userId: userProfile.userId,
            avatarUrl: userProfile.avatarUrl,
            bannerUrl: userProfile.bannerUrl,
            frameId: profileFrames.id,
            frameName: profileFrames.name,
            frameImageUrl: profileFrames.imageUrl,
            framePriceCoins: profileFrames.priceCoins,
        })
        .from(userProfile)
        .leftJoin(profileFrames, eq(userProfile.activeFrameId, profileFrames.id))
        .where(inArray(userProfile.userId, uniqueUserIds));

    rows.forEach((row) => {
        customizations.set(row.userId, {
            avatarUrl: row.avatarUrl,
            bannerUrl: row.bannerUrl,
            activeFrame: toCatalogItem(
                row.frameId,
                row.frameName,
                row.frameImageUrl,
                row.framePriceCoins
            ),
        });
    });

    return customizations;
};

export const setProfileAvatarUrl = async (
    userId: string,
    avatarUrl: string,
    avatarPublicId: string
) => {
    const [existing] = await db
        .select({ publicId: userProfile.avatarPublicId })
        .from(userProfile)
        .where(eq(userProfile.userId, userId))
        .limit(1);

    if (existing?.publicId && existing.publicId !== avatarPublicId) {
        try {
            await destroyCloudinaryImage(existing.publicId);
        } catch (error) {
            await destroyCloudinaryImage(avatarPublicId).catch(() => undefined);
            throw error;
        }
    }

    try {
        await db
            .insert(userProfile)
            .values({ userId, avatarUrl, avatarPublicId })
            .onConflictDoUpdate({
                target: userProfile.userId,
                set: {
                    avatarUrl,
                    avatarPublicId,
                    updatedAt: new Date(),
                },
            });
    } catch (error) {
        await destroyCloudinaryImage(avatarPublicId).catch(() => undefined);
        throw error;
    }

    return getProfileCustomization(userId);
};

export const removeProfileAvatar = async (userId: string) => {
    const [existing] = await db
        .select({
            avatarUrl: userProfile.avatarUrl,
            avatarPublicId: userProfile.avatarPublicId,
        })
        .from(userProfile)
        .where(eq(userProfile.userId, userId))
        .limit(1);

    if (!existing?.avatarUrl && !existing?.avatarPublicId) {
        return getProfileCustomization(userId);
    }

    await db
        .insert(userProfile)
        .values({ userId, avatarUrl: null, avatarPublicId: null })
        .onConflictDoUpdate({
            target: userProfile.userId,
            set: {
                avatarUrl: null,
                avatarPublicId: null,
                updatedAt: new Date(),
            },
        });

    if (existing.avatarPublicId) {
        try {
            await destroyCloudinaryImage(existing.avatarPublicId);
        } catch (error) {
            // Keep the previous picture usable when Cloudinary cleanup fails.
            await db
                .update(userProfile)
                .set({
                    avatarUrl: existing.avatarUrl,
                    avatarPublicId: existing.avatarPublicId,
                    updatedAt: new Date(),
                })
                .where(eq(userProfile.userId, userId));
            throw error;
        }
    }

    return getProfileCustomization(userId);
};

export const setProfileBannerUrl = async (
    userId: string,
    bannerUrl: string,
    bannerPublicId: string
) => {
    const [existing] = await db
        .select({ publicId: userProfile.bannerPublicId })
        .from(userProfile)
        .where(eq(userProfile.userId, userId))
        .limit(1);

    if (existing?.publicId && existing.publicId !== bannerPublicId) {
        try {
            await destroyCloudinaryImage(existing.publicId);
        } catch (error) {
            await destroyCloudinaryImage(bannerPublicId).catch(() => undefined);
            throw error;
        }
    }

    try {
        await db
            .insert(userProfile)
            .values({ userId, bannerUrl, bannerPublicId })
            .onConflictDoUpdate({
                target: userProfile.userId,
                set: {
                    bannerUrl,
                    bannerPublicId,
                    updatedAt: new Date(),
                },
            });
    } catch (error) {
        await destroyCloudinaryImage(bannerPublicId).catch(() => undefined);
        throw error;
    }

    return getProfileCustomization(userId);
};

export const equipProfileBanner = async (
    userId: string,
    bannerId: string | null
) => {
    const [existingProfile] = await db
        .select({ publicId: userProfile.bannerPublicId })
        .from(userProfile)
        .where(eq(userProfile.userId, userId))
        .limit(1);

    if (!bannerId) {
        if (existingProfile?.publicId) {
            await destroyCloudinaryImage(existingProfile.publicId);
        }

        await db
            .insert(userProfile)
            .values({ userId, bannerUrl: null, bannerPublicId: null })
            .onConflictDoUpdate({
                target: userProfile.userId,
                set: { bannerUrl: null, bannerPublicId: null, updatedAt: new Date() },
            });

        return getProfileCustomization(userId);
    }

    const selectedBanner = await db.transaction(async (tx) => {
        const [banner] = await tx
            .select({
                id: shopBanners.id,
                imageUrl: shopBanners.imageUrl,
            })
            .from(shopBanners)
            .where(and(eq(shopBanners.id, bannerId), eq(shopBanners.active, true)))
            .limit(1);

        if (!banner) {
            throw new ProfileCustomizationError("Banner not found", 404);
        }

        if (!banner.imageUrl) {
            throw new ProfileCustomizationError("Banner image is unavailable", 409);
        }

        const [ownedBanner] = await tx
            .select({ bannerId: userBanners.bannerId })
            .from(userBanners)
            .where(
                and(
                    eq(userBanners.userId, userId),
                    eq(userBanners.bannerId, banner.id)
                )
            )
            .limit(1);

        if (!ownedBanner) {
            throw new ProfileCustomizationError("Buy this banner before equipping it", 403);
        }

        return banner;
    });

    if (existingProfile?.publicId) {
        await destroyCloudinaryImage(existingProfile.publicId);
    }

    await db
        .insert(userProfile)
        .values({ userId, bannerUrl: selectedBanner.imageUrl, bannerPublicId: null })
        .onConflictDoUpdate({
            target: userProfile.userId,
            set: {
                bannerUrl: selectedBanner.imageUrl,
                bannerPublicId: null,
                updatedAt: new Date(),
            },
        });

    return getProfileCustomization(userId);
};

export const equipProfileFrame = async (
    userId: string,
    frameId: string | null
) => {
    if (!frameId) {
        await db
            .insert(userProfile)
            .values({ userId, activeFrameId: null })
            .onConflictDoUpdate({
                target: userProfile.userId,
                set: { activeFrameId: null, updatedAt: new Date() },
            });

        return getProfileCustomization(userId);
    }

    const userRole = await syncUserMembershipRole(userId);
    if (!userRole) {
        throw new ProfileCustomizationError("User not found", 404);
    }

    await db.transaction(async (tx) => {
        const [frame] = await tx
            .select()
            .from(profileFrames)
            .where(and(eq(profileFrames.id, frameId), eq(profileFrames.isActive, true)))
            .limit(1);

        if (!frame) {
            throw new ProfileCustomizationError("Frame not found", 404);
        }

        const [ownedFrame] = await tx
            .select({ frameId: userOwnedFrames.frameId })
            .from(userOwnedFrames)
            .where(
                and(
                    eq(userOwnedFrames.userId, userId),
                    eq(userOwnedFrames.frameId, frame.id)
                )
            )
            .limit(1);

        if (!ownedFrame && frame.priceCoins > 0) {
            throw new ProfileCustomizationError("Buy this frame before equipping it", 403);
        }

        if (!ownedFrame) {
            await tx
                .insert(userOwnedFrames)
                .values({ userId, frameId: frame.id })
                .onConflictDoNothing();
        }

        await tx
            .insert(userProfile)
            .values({ userId, activeFrameId: frame.id })
            .onConflictDoUpdate({
                target: userProfile.userId,
                set: { activeFrameId: frame.id, updatedAt: new Date() },
            });
    });

    return getProfileCustomization(userId);
};

export const getProfileFramesShop = async (
    userId: string
): Promise<{ userRole: UserRole; frames: ProfileShopItem[] }> => {
    const userRole = await syncUserMembershipRole(userId);
    if (!userRole) {
        throw new ProfileCustomizationError("User not found", 404);
    }

    const [frames, ownedRows] = await Promise.all([
        db
            .select()
            .from(profileFrames)
            .where(eq(profileFrames.isActive, true))
            .orderBy(asc(profileFrames.priceCoins), asc(profileFrames.name)),
        db
            .select({ frameId: userOwnedFrames.frameId })
            .from(userOwnedFrames)
            .where(eq(userOwnedFrames.userId, userId)),
    ]);
    const ownedIds = new Set(ownedRows.map((row) => row.frameId));

    return {
        userRole,
        frames: frames.map((frame) => mapFrameShopItem(frame, ownedIds)),
    };
};

export const purchaseProfileFrame = async (userId: string, frameId: string) => {
    const userRole = await syncUserMembershipRole(userId);
    if (!userRole) {
        throw new ProfileCustomizationError("User not found", 404);
    }

    await db.transaction(async (tx) => {
        const [frame] = await tx
            .select()
            .from(profileFrames)
            .where(and(eq(profileFrames.id, frameId), eq(profileFrames.isActive, true)))
            .limit(1);

        if (!frame) {
            throw new ProfileCustomizationError("Frame not found", 404);
        }

        const [ownedFrame] = await tx
            .select({ frameId: userOwnedFrames.frameId })
            .from(userOwnedFrames)
            .where(
                and(
                    eq(userOwnedFrames.userId, userId),
                    eq(userOwnedFrames.frameId, frame.id)
                )
            )
            .limit(1);

        if (ownedFrame) {
            return;
        }

        if (frame.priceCoins === 0) {
            await tx
                .insert(userOwnedFrames)
                .values({ userId, frameId: frame.id })
                .onConflictDoNothing();
            return;
        }

        await tx
            .insert(userWallets)
            .values({ userId })
            .onConflictDoNothing();

        const [wallet] = await tx
            .select()
            .from(userWallets)
            .where(eq(userWallets.userId, userId))
            .for("update");

        if (!wallet) {
            throw new ProfileCustomizationError("Wallet could not be created", 500);
        }

        if (wallet.balance < frame.priceCoins) {
            throw new ProfileCustomizationError("You do not have enough coins", 409);
        }

        const idempotencyKey = `profile-frame:${frame.id}`;
        const [existingTransaction] = await tx
            .select({
                type: coinTransactions.type,
                referenceId: coinTransactions.referenceId,
            })
            .from(coinTransactions)
            .where(
                and(
                    eq(coinTransactions.userId, userId),
                    eq(coinTransactions.idempotencyKey, idempotencyKey)
                )
            )
            .limit(1);

        if (existingTransaction) {
            if (
                existingTransaction.type !== "frame_purchase" ||
                existingTransaction.referenceId !== frame.id
            ) {
                throw new ProfileCustomizationError(
                    "Purchase key was already used for another shop action",
                    409
                );
            }

            await tx
                .insert(userOwnedFrames)
                .values({ userId, frameId: frame.id })
                .onConflictDoNothing();
            return;
        }

        const [updatedWallet] = await tx
            .update(userWallets)
            .set({
                balance: sql`${userWallets.balance} - ${frame.priceCoins}`,
                updatedAt: new Date(),
            })
            .where(eq(userWallets.userId, userId))
            .returning({ balance: userWallets.balance });

        if (!updatedWallet) {
            throw new ProfileCustomizationError("Wallet could not be updated", 500);
        }

        await tx.insert(coinTransactions).values({
            userId,
            type: "frame_purchase",
            amount: -frame.priceCoins,
            balanceAfter: updatedWallet.balance,
            referenceId: frame.id,
            idempotencyKey,
        });

        await tx
            .insert(userOwnedFrames)
            .values({ userId, frameId: frame.id })
            .onConflictDoNothing();
    });

    return getProfileFramesShop(userId);
};
