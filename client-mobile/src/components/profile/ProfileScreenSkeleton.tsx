import { View } from "react-native";

import { createThemedStyles, radii, spacing } from "../../styling/theme";
import { SkeletonBlock, SkeletonPulse } from "../ui/Skeleton";

type Props = {
    variant?: "self" | "public";
};

export default function ProfileScreenSkeleton({ variant = "self" }: Props) {
    return (
        <SkeletonPulse>
            <View style={styles.profileCard}>
                <SkeletonBlock style={styles.banner} radius={8} />
                <View style={styles.profileContent}>
                    <View style={styles.identityRow}>
                        <View style={styles.avatarShell}>
                            <SkeletonBlock style={styles.avatar} radius={999} />
                        </View>
                        <View style={styles.identityCopy}>
                            <SkeletonBlock style={styles.nameLine} />
                            <View style={styles.badgeRow}>
                                <SkeletonBlock style={styles.badge} radius={999} />
                                <SkeletonBlock style={styles.badgeWide} radius={999} />
                            </View>
                        </View>
                    </View>
                </View>
            </View>

            {variant === "self" ? (
                <View style={styles.xpWrap}>
                    <View style={styles.xpLabelRow}>
                        <SkeletonBlock style={styles.xpLabel} />
                        <SkeletonBlock style={styles.xpValue} />
                    </View>
                    <SkeletonBlock style={styles.xpTrack} radius={999} />
                </View>
            ) : null}

            {variant === "public" ? <PublicProfileSkeleton /> : <SelfProfileSkeleton />}
        </SkeletonPulse>
    );
}

function SelfProfileSkeleton() {
    return (
        <>
            <View style={styles.miniGrid}>
                {[0, 1].map((item) => (
                    <View key={`mini-${item}`} style={styles.miniCard}>
                        <SkeletonBlock style={styles.miniLabel} />
                        <SkeletonBlock style={styles.miniValue} />
                        <SkeletonBlock style={styles.miniTrack} radius={999} />
                        <SkeletonBlock style={styles.miniCaption} />
                    </View>
                ))}
            </View>

            {[0, 1].map((item) => (
                <View key={`detail-${item}`} style={styles.detailCard}>
                    <View style={styles.detailHeader}>
                        <View style={styles.detailHeaderCopy}>
                            <SkeletonBlock style={styles.detailTitle} />
                            <SkeletonBlock style={styles.detailSubtitle} />
                        </View>
                        <SkeletonBlock style={styles.liveBadge} radius={999} />
                    </View>
                    <SkeletonBlock style={styles.selector} radius={radii.input} />
                    <SkeletonBlock style={styles.chartCircle} radius={999} />
                    <View style={styles.metricGrid}>
                        {[0, 1, 2, 3].map((metric) => (
                            <SkeletonBlock
                                key={`metric-${item}-${metric}`}
                                style={styles.metricPill}
                                radius={14}
                            />
                        ))}
                    </View>
                </View>
            ))}

            <WeeklyCardSkeleton />
        </>
    );
}

function PublicProfileSkeleton() {
    return (
        <>
            <View style={styles.statsGrid}>
                {[0, 1, 2].map((item) => (
                    <View key={`stat-${item}`} style={styles.statCard}>
                        <SkeletonBlock style={styles.statValue} />
                        <SkeletonBlock style={styles.statLabel} />
                    </View>
                ))}
            </View>

            <View style={styles.sectionCard}>
                <View style={styles.sectionHeader}>
                    <SkeletonBlock style={styles.sectionTitle} />
                    <SkeletonBlock style={styles.sectionValue} />
                </View>
                <SkeletonBlock style={styles.sectionTrack} radius={999} />
            </View>

            <WeeklyCardSkeleton />

            <View style={styles.postsCard}>
                <View style={styles.postsHeader}>
                    <SkeletonBlock style={styles.postsTitle} />
                    <SkeletonBlock style={styles.postsCount} />
                </View>
                {[0, 1].map((item) => (
                    <View key={`post-${item}`} style={styles.postItem}>
                        <SkeletonBlock style={styles.postTag} radius={999} />
                        <SkeletonBlock style={styles.postDescriptionWide} />
                        <SkeletonBlock style={styles.postDescriptionShort} />
                        <SkeletonBlock style={styles.postVotes} />
                    </View>
                ))}
            </View>
        </>
    );
}

function WeeklyCardSkeleton() {
    return (
        <View style={styles.weeklyCard}>
            <View style={styles.sectionHeader}>
                <SkeletonBlock style={styles.sectionTitle} />
                <SkeletonBlock style={styles.sectionValue} />
            </View>
            <View style={styles.bars}>
                {[0, 1, 2, 3, 4, 5, 6].map((item) => (
                    <View key={`bar-${item}`} style={styles.barWrap}>
                        <SkeletonBlock style={styles.barValue} />
                        <SkeletonBlock
                            style={[
                                styles.barTrack,
                                { height: 58 + (item % 4) * 18 },
                            ]}
                            radius={999}
                        />
                        <SkeletonBlock style={styles.barDay} />
                    </View>
                ))}
            </View>
        </View>
    );
}

const styles = createThemedStyles((colors) => ({
    profileCard: {
        position: "relative",
        overflow: "hidden",
        borderRadius: 8,
        borderWidth: 1,
        borderColor: colors.accentBorder,
        backgroundColor: colors.surfaceMuted,
        minHeight: 180,
        marginBottom: 12,
    },
    banner: {
        position: "absolute",
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        width: "100%",
        height: "100%",
    },
    profileContent: {
        position: "absolute",
        top: 0,
        right: 12,
        bottom: 0,
        left: 12,
        justifyContent: "center",
        transform: [{ translateY: 10 }],
    },
    identityRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
    },
    avatarShell: {
        padding: 3,
        borderRadius: 999,
        backgroundColor: colors.surfaceMuted,
        borderWidth: 1,
        borderColor: colors.warning,
    },
    avatar: {
        width: 70,
        height: 70,
    },
    identityCopy: {
        flex: 1,
        minWidth: 0,
    },
    nameLine: {
        width: "54%",
        height: 20,
        marginTop: 8,
        marginBottom: 7,
    },
    badgeRow: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 6,
    },
    badge: {
        width: 70,
        height: 24,
    },
    badgeWide: {
        width: 98,
        height: 24,
    },
    xpWrap: {
        marginBottom: 12,
        paddingHorizontal: 12,
    },
    xpLabelRow: {
        flexDirection: "row",
        justifyContent: "space-between",
        marginBottom: 6,
    },
    xpLabel: {
        width: 96,
        height: 10,
    },
    xpValue: {
        width: 74,
        height: 10,
    },
    xpTrack: {
        height: 8,
        width: "100%",
    },
    miniGrid: {
        flexDirection: "row",
        gap: 10,
        marginBottom: 12,
    },
    miniCard: {
        flex: 1,
        backgroundColor: colors.homeCardSurface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 0,
        padding: 16,
    },
    miniLabel: {
        width: "72%",
        height: 10,
        marginBottom: 12,
    },
    miniValue: {
        width: 44,
        height: 31,
        marginBottom: 12,
    },
    miniTrack: {
        height: 4,
        width: "100%",
        marginBottom: 8,
    },
    miniCaption: {
        width: "84%",
        height: 10,
    },
    detailCard: {
        backgroundColor: colors.homeCardSurface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 0,
        padding: spacing.lg,
        marginBottom: 12,
    },
    detailHeader: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "flex-start",
        gap: 12,
        marginBottom: 12,
    },
    detailHeaderCopy: {
        flex: 1,
        gap: 7,
    },
    detailTitle: {
        width: 128,
        height: 16,
    },
    detailSubtitle: {
        width: 164,
        height: 11,
    },
    liveBadge: {
        width: 54,
        height: 25,
    },
    selector: {
        height: 50,
        width: "100%",
        marginBottom: 18,
    },
    chartCircle: {
        alignSelf: "center",
        width: 220,
        height: 220,
        marginBottom: 12,
    },
    metricGrid: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 8,
    },
    metricPill: {
        width: "48%",
        height: 58,
    },
    statsGrid: {
        flexDirection: "row",
        gap: 10,
        marginBottom: 14,
    },
    statCard: {
        flex: 1,
        minHeight: 90,
        backgroundColor: colors.homeCardSurface,
        borderRadius: 0,
        borderWidth: 1,
        borderColor: colors.border,
        paddingVertical: 18,
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
    },
    statValue: {
        width: 38,
        height: 24,
    },
    statLabel: {
        width: "70%",
        height: 10,
    },
    sectionCard: {
        backgroundColor: colors.homeCardSurface,
        borderRadius: 0,
        borderWidth: 1,
        borderColor: colors.border,
        padding: 18,
        gap: 14,
        marginBottom: 14,
    },
    sectionHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
    },
    sectionTitle: {
        width: 128,
        height: 16,
    },
    sectionValue: {
        width: 74,
        height: 12,
    },
    sectionTrack: {
        height: 10,
        width: "100%",
    },
    weeklyCard: {
        backgroundColor: colors.homeCardSurface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 0,
        padding: 16,
        marginBottom: 12,
    },
    bars: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "flex-end",
        height: 150,
        gap: 7,
        marginTop: 18,
    },
    barWrap: {
        flex: 1,
        alignItems: "center",
        justifyContent: "flex-end",
        gap: 6,
        height: "100%",
    },
    barValue: {
        width: 18,
        height: 9,
    },
    barTrack: {
        width: 10,
    },
    barDay: {
        width: 20,
        height: 9,
    },
    postsCard: {
        backgroundColor: colors.homeCardSurface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 0,
        padding: 16,
    },
    postsHeader: {
        flexDirection: "row",
        justifyContent: "space-between",
        marginBottom: 14,
    },
    postsTitle: {
        width: 64,
        height: 15,
    },
    postsCount: {
        width: 30,
        height: 11,
    },
    postItem: {
        paddingVertical: 12,
        borderTopWidth: 1,
        borderTopColor: colors.borderSoft,
    },
    postTag: {
        width: 82,
        height: 24,
        marginBottom: 10,
    },
    postDescriptionWide: {
        width: "90%",
        height: 11,
        marginBottom: 8,
    },
    postDescriptionShort: {
        width: "62%",
        height: 11,
        marginBottom: 10,
    },
    postVotes: {
        alignSelf: "flex-end",
        width: 42,
        height: 10,
    },
}));
