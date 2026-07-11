import type { ReactNode } from "react";
import { Text, View } from "react-native";

import type { ProfileCatalogItem } from "../../api/profile";
import { createThemedStyles, fonts } from "../../styling/theme";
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
    eyebrow?: string;
    detailText?: string;
    rightAction?: ReactNode;
    children?: ReactNode;
};

export default function ProfileCard({
    username,
    role,
    avatarUrl,
    bannerUrl,
    activeFrame,
    initials,
    level,
    streak,
    eyebrow = "Member Profile",
    detailText,
    rightAction,
    children,
}: Props) {
    const hasBanner = Boolean(bannerUrl);

    return (
        <View style={[styles.card, !hasBanner && styles.emptyCard]}>
            <ProfileBanner bannerUrl={bannerUrl} height={180}>
                <View style={styles.cardFill}>
                    <View style={styles.bannerTopRow}>
                        <Text style={[styles.eyebrow, !hasBanner && styles.emptyEyebrow]}>
                            {eyebrow}
                        </Text>
                        {rightAction}
                    </View>

                    <View style={styles.bannerBody}>
                        <View style={styles.bannerIdentityRow}>
                            <View style={[styles.avatarShell, !hasBanner && styles.emptyAvatarShell]}>
                                <AvatarWithFrame
                                    avatarUrl={avatarUrl}
                                    frame={activeFrame}
                                    initials={initials}
                                    size={70}
                                />
                            </View>
                            <View style={styles.identityCopy}>
                                <View style={styles.badgeRow}>
                                    <View style={[styles.badge, !hasBanner && styles.emptyBadge]}>
                                        <Text style={[styles.badgeText, !hasBanner && styles.emptyBadgeText]}>
                                            Level {level}
                                        </Text>
                                    </View>
                                    <View style={[styles.badge, !hasBanner && styles.emptyBadge]}>
                                        <Text style={[styles.badgeText, !hasBanner && styles.emptyBadgeText]}>
                                            {streak} day streak
                                        </Text>
                                    </View>
                                </View>
                                <View style={styles.nameRow}>
                                    <Text
                                        style={[styles.name, !hasBanner && styles.emptyName]}
                                        numberOfLines={1}
                                    >
                                        {username}
                                    </Text>
                                    <PremiumVerificationTick role={role} size={18} />
                                </View>
                            </View>
                        </View>

                        {detailText || children ? (
                            <View style={styles.content}>
                                {detailText ? (
                                    <Text style={[styles.detailText, !hasBanner && styles.emptyDetailText]}>
                                        {detailText}
                                    </Text>
                                ) : null}
                                {children}
                            </View>
                        ) : null}
                    </View>
                </View>
            </ProfileBanner>
        </View>
    );
}

const styles = createThemedStyles((colors) => ({
    card: {
        overflow: "hidden",
        borderRadius: 8,
        borderWidth: 1,
        borderColor: colors.accentBorder,
        backgroundColor: colors.surfaceMuted,
        marginBottom: 12,
    },
    emptyCard: {
        borderColor: colors.border,
        backgroundColor: colors.surface,
    },
    cardFill: {
        position: "relative",
        minHeight: 180,
    },
    bannerBody: {
        position: "absolute",
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        justifyContent: "center",
        paddingHorizontal: 12,
        transform: [{ translateY: 10 }],
    },
    bannerTopRow: {
        position: "absolute",
        top: 0,
        right: 0,
        left: 0,
        zIndex: 1,
        minHeight: 44,
        flexDirection: "row",
        alignItems: "flex-start",
        justifyContent: "space-between",
        paddingHorizontal: 12,
        paddingTop: 12,
    },
    eyebrow: {
        color: colors.warning,
        fontFamily: fonts.labelStrong,
        fontSize: 10,
        textTransform: "uppercase",
    },
    emptyEyebrow: {
        color: colors.accent,
    },
    bannerIdentityRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
    },
    content: {
        paddingTop: 14,
    },
    avatarShell: {
        padding: 3,
        borderRadius: 999,
        backgroundColor: "rgba(0, 0, 0, 0.58)",
        borderWidth: 1,
        borderColor: colors.warning,
    },
    emptyAvatarShell: {
        backgroundColor: colors.elevated,
        borderColor: colors.accentBorder,
    },
    identityCopy: {
        flex: 1,
        minWidth: 0,
    },
    nameRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        marginTop: 3,
    },
    name: {
        flexShrink: 1,
        color: "#FFFFFF",
        fontFamily: fonts.heading,
        fontSize: 20,
        fontWeight: "900",
    },
    emptyName: {
        color: colors.text,
    },
    badgeRow: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 6,
    },
    badge: {
        borderRadius: 999,
        paddingHorizontal: 8,
        paddingVertical: 3,
        backgroundColor: "rgba(0, 0, 0, 0.42)",
        borderWidth: 1,
        borderColor: colors.warningBorder,
    },
    emptyBadge: {
        backgroundColor: colors.accentSoft,
        borderColor: colors.accentBorder,
    },
    badgeText: {
        color: colors.warning,
        fontFamily: fonts.labelStrong,
        fontSize: 10,
        fontWeight: "800",
    },
    emptyBadgeText: {
        color: colors.accent,
    },
    detailText: {
        color: "rgba(255, 255, 255, 0.84)",
        fontFamily: fonts.body,
        fontSize: 13,
        fontStyle: "italic",
        textAlign: "center",
        textShadowColor: "rgba(0, 0, 0, 0.72)",
        textShadowOffset: { width: 0, height: 1 },
        textShadowRadius: 4,
    },
    emptyDetailText: {
        color: colors.textSecondary,
        textShadowColor: "transparent",
        textShadowRadius: 0,
    },
}));
