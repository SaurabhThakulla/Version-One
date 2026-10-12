import { Ionicons } from "@expo/vector-icons";
import type { ReactNode } from "react";
import { Text, TouchableOpacity, View } from "react-native";

import type { ProfileCatalogItem } from "../../api/profile";
import { colors, createThemedStyles, fonts, radii, spacing } from "../../styling/theme";
import type { UserRole } from "../../types/user";
import PremiumVerificationTick from "../ui/PremiumVerificationTick";
import AvatarWithFrame from "./AvatarWithFrame";
import ProfileBanner from "./ProfileBanner";

type Props = {
    username: string;
    role?: UserRole | null;
    avatarUrl?: string | null;
    bannerUrl?: string | null;
    activeFrame?: ProfileCatalogItem | null;
    initials: string;
    level: number;
    streak: number;
    followers: number;
    following: number;
    xp: number;
    xpForNextLevel: number;
    /** 0-100, already floored so a little progress still shows. */
    xpPercent: number;
    onFollowersPress: () => void;
    onFollowingPress: () => void;
    /** Your own profile only: the settings button on the banner. */
    onSettingsPress?: () => void;
    /** Opens how streaks work. */
    onStreakPress?: () => void;
    /** A line under the name, e.g. "Joined March 2026". */
    subtitle?: string;
    /** Someone else's profile: the Follow button, under the pills. */
    action?: ReactNode;
    /** Off for a private profile, whose progress is not for others to see. */
    showLevelProgress?: boolean;
};

const BANNER_HEIGHT = 128;
const AVATAR_SIZE = 92;

/**
 * The top of your own profile: banner, avatar, who you are, who follows you,
 * and how close the next level is -- in one block instead of four.
 *
 * Someone else's profile keeps ProfileCard; this one carries the settings
 * entry and the level progress, which only make sense on your own.
 */
export default function ProfileHero({
    username,
    role,
    avatarUrl,
    bannerUrl,
    activeFrame,
    initials,
    level,
    streak,
    followers,
    following,
    xp,
    xpForNextLevel,
    xpPercent,
    onFollowersPress,
    onFollowingPress,
    onSettingsPress,
    onStreakPress,
    subtitle,
    action,
    showLevelProgress = true,
}: Props) {
    const isPremium = role === "premium" || role === "admin";

    return (
        <View style={styles.hero}>
            <ProfileBanner bannerUrl={bannerUrl} height={BANNER_HEIGHT} radius={0}>
                <View style={styles.bannerFill}>
                    {onSettingsPress ? (
                        <TouchableOpacity
                            accessibilityLabel="Open profile settings"
                            accessibilityRole="button"
                            activeOpacity={0.84}
                            style={styles.settingsButton}
                            onPress={onSettingsPress}
                        >
                            <Ionicons name="settings-outline" size={18} color="#FFFFFF" />
                        </TouchableOpacity>
                    ) : null}
                </View>
            </ProfileBanner>

            <View style={styles.body}>
                <View style={styles.avatarRing}>
                    <AvatarWithFrame
                        avatarUrl={avatarUrl}
                        frame={activeFrame}
                        initials={initials}
                        size={AVATAR_SIZE}
                    />
                </View>

                <View style={styles.nameRow}>
                    <Text style={styles.name} numberOfLines={1}>
                        {username}
                    </Text>
                    <PremiumVerificationTick role={role} size={18} />
                </View>
                {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}

                <View style={styles.pills}>
                    <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel={`${streak} day streak. How streaks work`}
                        activeOpacity={0.8}
                        disabled={!onStreakPress}
                        style={[styles.pill, styles.streakPill]}
                        onPress={onStreakPress}
                    >
                        <Ionicons name="flame" size={13} color={colors.warning} />
                        <Text style={[styles.pillText, styles.streakPillText]}>
                            {streak} day streak
                        </Text>
                    </TouchableOpacity>
                    {isPremium ? (
                        <View style={[styles.pill, styles.premiumPill]}>
                            <Ionicons name="star" size={12} color={colors.accent} />
                            <Text style={[styles.pillText, styles.premiumPillText]}>
                                {role === "admin" ? "Admin" : "Premium"}
                            </Text>
                        </View>
                    ) : null}
                </View>

                {action ? <View style={styles.action}>{action}</View> : null}

                <View style={styles.stats}>
                    <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel={`View ${followers} followers`}
                        style={styles.stat}
                        onPress={onFollowersPress}
                    >
                        <Text style={styles.statValue}>{followers.toLocaleString()}</Text>
                        <Text style={styles.statLabel}>Followers</Text>
                    </TouchableOpacity>
                    <View style={styles.statDivider} />
                    <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel={`View ${following} following`}
                        style={styles.stat}
                        onPress={onFollowingPress}
                    >
                        <Text style={styles.statValue}>{following.toLocaleString()}</Text>
                        <Text style={styles.statLabel}>Following</Text>
                    </TouchableOpacity>
                    <View style={styles.statDivider} />
                    <View style={styles.stat}>
                        <Text style={styles.statValue}>{level}</Text>
                        <Text style={styles.statLabel}>Level</Text>
                    </View>
                </View>

                {showLevelProgress ? (
                <View style={styles.levelBlock}>
                    <View style={styles.levelRow}>
                        <Text style={styles.levelTitle}>Level {level}</Text>
                        <Text style={styles.levelValue}>
                            {xp.toLocaleString()} / {xpForNextLevel.toLocaleString()} Aura to Level {level + 1}
                        </Text>
                    </View>
                    <View style={styles.levelTrack}>
                        <View style={[styles.levelFill, { width: `${xpPercent}%` }]} />
                    </View>
                </View>
                ) : null}
            </View>
        </View>
    );
}

const styles = createThemedStyles((colors) => ({
    hero: {
        marginBottom: 12,
        backgroundColor: colors.homeCardSurface,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
    },
    bannerFill: {
        minHeight: BANNER_HEIGHT,
        alignItems: "flex-end",
        padding: spacing.md,
    },
    settingsButton: {
        width: 36,
        height: 36,
        borderRadius: 18,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "rgba(0, 0, 0, 0.45)",
    },
    body: {
        alignItems: "center",
        paddingHorizontal: spacing.lg,
        paddingBottom: spacing.lg,
    },
    // Pulls the avatar up so it sits half over the banner.
    avatarRing: {
        marginTop: -(AVATAR_SIZE / 2) - 4,
        padding: 4,
        borderRadius: 999,
        backgroundColor: colors.homeCardSurface,
    },
    nameRow: {
        maxWidth: "100%",
        marginTop: spacing.sm,
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
    },
    name: {
        flexShrink: 1,
        color: colors.text,
        fontFamily: fonts.display,
        fontSize: 22,
        lineHeight: 28,
    },
    subtitle: {
        marginTop: 2,
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 12,
    },
    action: {
        alignSelf: "stretch",
        marginTop: spacing.md,
    },
    pills: {
        marginTop: spacing.sm,
        flexDirection: "row",
        flexWrap: "wrap",
        justifyContent: "center",
        gap: spacing.sm,
    },
    pill: {
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: radii.pill,
    },
    pillText: {
        fontFamily: fonts.labelStrong,
        fontSize: 12,
    },
    streakPill: {
        backgroundColor: colors.warningSoft,
    },
    streakPillText: {
        color: colors.warning,
    },
    premiumPill: {
        backgroundColor: colors.accentSoft,
    },
    premiumPillText: {
        color: colors.accent,
    },
    stats: {
        alignSelf: "stretch",
        marginTop: spacing.lg,
        paddingVertical: spacing.md,
        flexDirection: "row",
        alignItems: "center",
        borderRadius: radii.input,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.background,
    },
    stat: {
        flex: 1,
        alignItems: "center",
        gap: 2,
    },
    statValue: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 17,
    },
    statLabel: {
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 11,
    },
    statDivider: {
        width: 1,
        height: 28,
        backgroundColor: colors.border,
    },
    levelBlock: {
        alignSelf: "stretch",
        marginTop: spacing.lg,
    },
    levelRow: {
        flexDirection: "row",
        alignItems: "baseline",
        justifyContent: "space-between",
        gap: spacing.sm,
        marginBottom: 7,
    },
    levelTitle: {
        color: colors.text,
        fontFamily: fonts.labelStrong,
        fontSize: 13,
    },
    levelValue: {
        flexShrink: 1,
        color: colors.textMuted,
        fontFamily: fonts.body,
        fontSize: 11,
        textAlign: "right",
    },
    levelTrack: {
        height: 8,
        borderRadius: radii.pill,
        overflow: "hidden",
        backgroundColor: colors.border,
    },
    levelFill: {
        height: "100%",
        borderRadius: radii.pill,
        backgroundColor: colors.accent,
    },
}));
