import { ReactNode } from "react";
import { Text, View } from "react-native";

import { createThemedStyles } from "../../styling/theme";
import { SkeletonBlock, SkeletonPulse } from "../ui/Skeleton";
import ProfilePostCard from "./ProfilePostCard";

export type ProfilePostListItem = {
    id: string;
    title: string;
    description: string;
    votes: number;
    commentsCount?: number;
    showMeta?: boolean;
    isEdited?: boolean;
    timeLabel?: string;
    descriptionNumberOfLines?: number;
    actions?: ReactNode;
};

type Props = {
    title: string;
    countLabel: string;
    emptyText: string;
    posts: ProfilePostListItem[];
    isLoading?: boolean;
    skeletonCount?: number;
};

/**
 * Presentational posts card (header + list of post cards + empty state).
 * Pure UI — the parent builds the item descriptors (including any per-post
 * actions) and passes them in.
 */
export default function ProfilePostsList({
    title,
    countLabel,
    emptyText,
    posts,
    isLoading = false,
    skeletonCount = 3,
}: Props) {
    if (isLoading) {
        return (
            <ProfilePostsListSkeleton
                title={title}
                countLabel={countLabel}
                skeletonCount={skeletonCount}
            />
        );
    }

    return (
        <View style={styles.postsCard}>
            <View style={styles.postsHeader}>
                <Text style={styles.postsTitle}>{title}</Text>
                <Text style={styles.postsCount}>{countLabel}</Text>
            </View>

            {posts.length === 0 ? (
                <Text style={styles.emptyText}>{emptyText}</Text>
            ) : (
                posts.map((post) => (
                    <ProfilePostCard
                        key={post.id}
                        title={post.title}
                        description={post.description}
                        votes={post.votes}
                        commentsCount={post.commentsCount}
                        showMeta={post.showMeta}
                        isEdited={post.isEdited}
                        timeLabel={post.timeLabel}
                        descriptionNumberOfLines={post.descriptionNumberOfLines}
                        actions={post.actions}
                    />
                ))
            )}
        </View>
    );
}

export function ProfilePostsListSkeleton({
    title,
    countLabel,
    skeletonCount = 3,
}: {
    title?: string;
    countLabel?: string;
    skeletonCount?: number;
}) {
    return (
        <SkeletonPulse style={styles.postsCard}>
            <View style={styles.postsHeader}>
                {title ? (
                    <Text style={styles.postsTitle}>{title}</Text>
                ) : (
                    <SkeletonBlock style={styles.skeletonHeaderTitle} />
                )}
                {countLabel ? (
                    <Text style={styles.postsCount}>{countLabel}</Text>
                ) : (
                    <SkeletonBlock style={styles.skeletonHeaderCount} />
                )}
            </View>

            {Array.from({ length: skeletonCount }).map((_, index) => (
                <View key={`post-skeleton-${index}`} style={styles.skeletonPostItem}>
                    <View style={styles.skeletonTopRow}>
                        <View style={styles.skeletonBadgeRow}>
                            <SkeletonBlock style={styles.skeletonBadge} radius={6} />
                            {index === 0 ? (
                                <SkeletonBlock style={styles.skeletonSmallBadge} radius={6} />
                            ) : null}
                        </View>
                        <SkeletonBlock style={styles.skeletonTime} />
                    </View>
                    <SkeletonBlock style={styles.skeletonTitlePill} radius={999} />
                    <SkeletonBlock style={styles.skeletonDescriptionWide} />
                    <SkeletonBlock style={styles.skeletonDescriptionMedium} />
                    <View style={styles.skeletonMetaRow}>
                        <View style={styles.skeletonActionsRow}>
                            <SkeletonBlock style={styles.skeletonAction} radius={999} />
                            <SkeletonBlock style={styles.skeletonAction} radius={999} />
                        </View>
                        <SkeletonBlock style={styles.skeletonVotes} />
                    </View>
                </View>
            ))}
        </SkeletonPulse>
    );
}

const styles = createThemedStyles((colors) => ({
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
        color: colors.text,
        fontSize: 15,
        fontWeight: "700",
    },
    postsCount: {
        color: colors.textSecondary,
        fontSize: 11,
    },
    emptyText: {
        color: colors.textSecondary,
        textAlign: "center",
        paddingVertical: 20,
    },
    skeletonHeaderTitle: {
        width: 86,
        height: 15,
    },
    skeletonHeaderCount: {
        width: 48,
        height: 11,
    },
    skeletonPostItem: {
        paddingVertical: 12,
        borderTopWidth: 1,
        borderTopColor: colors.borderSoft,
    },
    skeletonTopRow: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        marginBottom: 8,
    },
    skeletonBadgeRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
    },
    skeletonBadge: {
        width: 48,
        height: 22,
    },
    skeletonSmallBadge: {
        width: 54,
        height: 22,
    },
    skeletonTime: {
        width: 46,
        height: 10,
    },
    skeletonTitlePill: {
        width: 96,
        height: 24,
        marginBottom: 8,
    },
    skeletonDescriptionWide: {
        width: "92%",
        height: 11,
        marginBottom: 7,
    },
    skeletonDescriptionMedium: {
        width: "68%",
        height: 11,
        marginBottom: 10,
    },
    skeletonMetaRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
    },
    skeletonActionsRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
    },
    skeletonAction: {
        width: 50,
        height: 26,
    },
    skeletonVotes: {
        width: 42,
        height: 10,
    },
}));
