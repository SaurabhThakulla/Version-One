import { ReactNode } from "react";
import { Text, View } from "react-native";

import { createThemedStyles, fonts } from "../../styling/theme";

type Props = {
    title: string;
    description: string;
    votes: number;
    commentsCount?: number;
    /** Show the top meta row ("Post" tag, optional "Edited" tag and time). */
    showMeta?: boolean;
    isEdited?: boolean;
    timeLabel?: string;
    descriptionNumberOfLines?: number;
    /** Optional footer-left actions (e.g. Edit / Delete buttons). */
    actions?: ReactNode;
};

/**
 * Presentational card for a single profile post. Pure UI — all behaviour
 * (edit/delete handlers, time computation, etc.) is provided by the parent
 * through props.
 */
export default function ProfilePostCard({
    title,
    description,
    votes,
    commentsCount = 0,
    showMeta = false,
    isEdited = false,
    timeLabel,
    descriptionNumberOfLines,
    actions,
}: Props) {
    return (
        <View style={styles.postItem}>
            {showMeta ? (
                <View style={styles.postTopRow}>
                    <View style={styles.postBadges}>
                        <View style={styles.postTag}>
                            <Text style={styles.postTagText}>Post</Text>
                        </View>
                        {isEdited ? (
                            <View style={styles.editedTag}>
                                <Text style={styles.editedTagText}>Edited</Text>
                            </View>
                        ) : null}
                    </View>
                    {timeLabel ? <Text style={styles.postTime}>{timeLabel}</Text> : null}
                </View>
            ) : null}

            <View style={styles.titleTagRow}>
                <View style={styles.titleTag}>
                    <Text style={styles.titleTagText}>{title}</Text>
                </View>
            </View>
            <Text style={styles.postDescription} numberOfLines={descriptionNumberOfLines}>
                {description}
            </Text>

            <View style={styles.postMeta}>
                <View style={styles.postActions}>{actions}</View>
                <View style={styles.engagementSummary}>
                    <Text style={styles.votes}>∞ {votes}</Text>
                    <Text style={styles.comments}>{commentsCount} comments</Text>
                </View>
            </View>
        </View>
    );
}

const styles = createThemedStyles((colors) => ({
    postItem: {
        paddingVertical: 12,
        borderTopWidth: 1,
        borderTopColor: colors.borderSoft,
    },
    postTopRow: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        marginBottom: 6,
    },
    postBadges: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
    },
    postTag: {
        backgroundColor: colors.accentSoft,
        borderWidth: 1,
        borderColor: colors.accentStrong,
        borderRadius: 6,
        paddingHorizontal: 8,
        paddingVertical: 3,
    },
    postTagText: {
        color: colors.accent,
        fontFamily: fonts.labelStrong,
        fontSize: 9,
        fontWeight: "700",
        textTransform: "uppercase",
    },
    editedTag: {
        backgroundColor: colors.accentSoft,
        borderWidth: 1,
        borderColor: colors.accentStrong,
        borderRadius: 6,
        paddingHorizontal: 8,
        paddingVertical: 3,
    },
    editedTagText: {
        color: colors.accent,
        fontSize: 9,
        fontWeight: "700",
        textTransform: "uppercase",
    },
    postTime: {
        color: colors.textSecondary,
        fontSize: 10,
    },
    titleTagRow: {
        flexDirection: "row",
        marginBottom: 6,
    },
    titleTag: {
        alignSelf: "flex-start",
        backgroundColor: colors.accentSoft,
        borderWidth: 1,
        borderColor: colors.accentStrong,
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 4,
    },
    titleTagText: {
        color: colors.accent,
        fontFamily: fonts.labelStrong,
        fontSize: 10,
        fontWeight: "700",
        letterSpacing: 0.4,
        textTransform: "uppercase",
    },
    postDescription: {
        color: colors.textSecondary,
        fontSize: 11,
        lineHeight: 17,
        marginBottom: 8,
    },
    postMeta: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
    },
    postActions: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
    },
    votes: {
        color: colors.accent,
        fontSize: 10,
    },
    engagementSummary: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
    },
    comments: {
        color: colors.textSecondary,
        fontSize: 10,
    },
}));
