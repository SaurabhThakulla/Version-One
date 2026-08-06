import { eq } from "drizzle-orm";

import { db } from "../db/index.js";
import { appVersionRequirements } from "../db/schema.js";

export type AppPlatform = "ios" | "android";

/**
 * Compares two dot-separated numeric version strings ("1.0.2" vs "1.2").
 * Missing segments count as 0, so "1.2" == "1.2.0". Returns negative when `a`
 * is older than `b`, positive when newer, 0 when equal.
 *
 * Deliberately not a semver library: this project's versions are plain
 * numeric app.json/app.config strings with no pre-release or build metadata,
 * so a three-line comparator is enough and has nothing extra to get wrong.
 */
export const compareVersions = (a: string, b: string): number => {
    const partsA = a.trim().split(".");
    const partsB = b.trim().split(".");
    const length = Math.max(partsA.length, partsB.length);

    for (let index = 0; index < length; index += 1) {
        const numA = Number(partsA[index] ?? 0);
        const numB = Number(partsB[index] ?? 0);
        const safeA = Number.isFinite(numA) ? numA : 0;
        const safeB = Number.isFinite(numB) ? numB : 0;
        if (safeA !== safeB) {
            return safeA - safeB;
        }
    }

    return 0;
};

export type AppVersionRequirement = {
    platform: AppPlatform;
    minimumVersion: string;
    updateUrl: string | null;
    message: string | null;
};

const DEFAULT_MESSAGE = "A new version of Aurax Fit is required to continue.";

export const getVersionRequirement = async (
    platform: AppPlatform
): Promise<AppVersionRequirement | null> => {
    const [row] = await db
        .select()
        .from(appVersionRequirements)
        .where(eq(appVersionRequirements.platform, platform))
        .limit(1);

    return row ?? null;
};

export type VersionCheckResult = {
    updateRequired: boolean;
    minimumVersion: string;
    updateUrl: string | null;
    message: string;
};

/**
 * Decides whether the given client version must update. No configured row
 * for the platform is treated as "nothing required" (fail-open) rather than
 * an error - an admin has simply never restricted that platform yet.
 */
export const checkAppVersion = async (
    platform: AppPlatform,
    clientVersion: string
): Promise<VersionCheckResult> => {
    const requirement = await getVersionRequirement(platform);
    if (!requirement) {
        return {
            updateRequired: false,
            minimumVersion: clientVersion,
            updateUrl: null,
            message: DEFAULT_MESSAGE,
        };
    }

    return {
        updateRequired: compareVersions(clientVersion, requirement.minimumVersion) < 0,
        minimumVersion: requirement.minimumVersion,
        updateUrl: requirement.updateUrl,
        message: requirement.message ?? DEFAULT_MESSAGE,
    };
};

export const listVersionRequirements = async (): Promise<AppVersionRequirement[]> =>
    db.select().from(appVersionRequirements);

export type VersionRequirementUpdate = {
    minimumVersion: string;
    // Undefined means "leave as-is"; null explicitly clears the field.
    // Distinguishing the two matters here specifically: an admin bumping only
    // minimumVersion must not silently wipe out a previously-set updateUrl.
    updateUrl?: string | null | undefined;
    message?: string | null | undefined;
};

export const upsertVersionRequirement = async (
    platform: AppPlatform,
    values: VersionRequirementUpdate
): Promise<AppVersionRequirement> => {
    const [row] = await db
        .insert(appVersionRequirements)
        .values({
            platform,
            minimumVersion: values.minimumVersion,
            updateUrl: values.updateUrl ?? null,
            message: values.message ?? null,
        })
        .onConflictDoUpdate({
            target: appVersionRequirements.platform,
            set: {
                minimumVersion: values.minimumVersion,
                ...(values.updateUrl !== undefined ? { updateUrl: values.updateUrl } : {}),
                ...(values.message !== undefined ? { message: values.message } : {}),
                updatedAt: new Date(),
            },
        })
        .returning();

    if (!row) {
        throw new Error("Could not save version requirement");
    }

    return row;
};
