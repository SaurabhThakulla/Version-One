import { ReactNode } from "react";
import { Text, View } from "react-native";

import { createThemedStyles, radii } from "../../styling/theme";
import ProfilePostCard from "./ProfilePostCard";

export type ProfilePostListItem = {
    id: string;
    title: string;
    description: string;
    votes: number;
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
}: Props) {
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

const styles = createThemedStyles((colors) => ({
    postsCard: {
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: radii.card,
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
}));
