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
    return (
        <View style={styles.card}>
            <ProfileBanner bannerUrl={bannerUrl} height={116}>
                <View style={styles.bannerTopRow}>
                    <Text style={styles.eyebrow}>{eyebrow}</Text>
                    {rightAction}
                </View>
            </ProfileBanner>

            <View style={styles.content}>
                <View style={styles.identityRow}>
                    <View style={styles.avatarLift}>
                        <AvatarWithFrame
                            avatarUrl={avatarUrl}
                            frame={activeFrame}
                            initials={initials}
                            size={76}
                        />
                    </View>
                    <View style={styles.identityCopy}>
                        <View style={styles.nameRow}>
                            <Text style={styles.name} numberOfLines={1}>
                                {username}
                            </Text>
                            <PremiumVerificationTick role={role} size={18} />
                        </View>
                        <View style={styles.badgeRow}>
                            <View style={styles.badge}>
                                <Text style={styles.badgeText}>Level {level}</Text>
                            </View>
                            <View style={styles.badge}>
                                <Text style={styles.badgeText}>{streak} day streak</Text>
                            </View>
                        </View>
                        {detailText ? <Text style={styles.detailText}>{detailText}</Text> : null}
                    </View>
                </View>
                {children}
            </View>
        </View>
    );
}

const styles = createThemedStyles((colors) => ({
    card: {
        overflow: "hidden",
        borderRadius: 0,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.homeCardSurface,
        marginBottom: 12,
    },
    bannerTopRow: {
        minHeight: 54,
        flexDirection: "row",
        alignItems: "flex-start",
        justifyContent: "space-between",
        paddingHorizontal: 12,
        paddingTop: 12,
    },
    eyebrow: {
        color: colors.textTertiary,
        fontFamily: fonts.labelStrong,
        fontSize: 10,
        textTransform: "uppercase",
    },
    content: {
        paddingHorizontal: 14,
        paddingBottom: 14,
    },
    identityRow: {
        flexDirection: "row",
        alignItems: "flex-start",
        gap: 13,
        marginTop: -8,
        marginLeft: 15,
    },
    avatarLift: {
        padding: 3,
        borderRadius: 999,
        backgroundColor: colors.surfaceMuted,
    },
    identityCopy: {
        flex: 1,
        marginTop: 8,
        paddingBottom: 2,
    },
    nameRow: {
        minHeight: 28,
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
    },
    name: {
        flexShrink: 1,
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 20,
        fontWeight: "900",
    },
    badgeRow: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 6,
        marginTop: 6,
    },
    badge: {
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 4,
        backgroundColor: colors.accentSoft,
        borderWidth: 1,
        borderColor: colors.accentBorder,
    },
    badgeText: {
        color: colors.accent,
        fontFamily: fonts.labelStrong,
        fontSize: 10,
        fontWeight: "800",
    },
    detailText: {
        marginTop: 7,
        color: colors.success,
        fontFamily: fonts.body,
        fontSize: 11,
    },
}));
