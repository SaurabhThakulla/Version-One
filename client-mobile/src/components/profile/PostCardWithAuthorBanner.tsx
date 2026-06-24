import { useState, type ReactNode } from "react";
import { Image, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import type { Post } from "../../api/posts";
import { colors as themeColors, createThemedStyles, fonts } from "../../styling/theme";
import PremiumVerificationTick from "../ui/PremiumVerificationTick";
import AvatarWithFrame from "./AvatarWithFrame";

type Props = {
    post: Post;
    initials: string;
    /** Primary "like" control (the animated infinity vote button). */
    voteControl?: ReactNode;
    onAuthorPress?: () => void;
    onComment?: () => void;
    onShare?: () => void;
    onSave?: () => void;
    onMore?: () => void;
};

const formatRelativeTime = (iso: string) => {
    const then = new Date(iso).getTime();
    if (Number.isNaN(then)) return "now";

    const seconds = Math.max(0, Math.floor((Date.now() - then) / 1000));
    if (seconds < 60) return "just now";

    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m`;

    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h`;

    const days = Math.floor(hours / 24);
    if (days < 7) return `${days}d`;

    const weeks = Math.floor(days / 7);
    if (weeks < 5) return `${weeks}w`;

    return new Date(iso).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
    });
};

const formatVotes = (votes: number) =>
    `${votes.toLocaleString()} ${votes === 1 ? "vote" : "votes"}`;

export default function PostCardWithAuthorBanner({
    post,
    initials,
    voteControl,
    onAuthorPress,
    onSave,
    onMore,
}: Props) {
    const [isSaved, setIsSaved] = useState(false);
    const hasDescription = post.description.trim().length > 0;
    const handleSavePress = () => {
        setIsSaved((current) => !current);
        onSave?.();
    };

    return (
        <View style={styles.card}>
            <View style={styles.header}>
                <TouchableOpacity
                    activeOpacity={0.74}
                    accessibilityRole="button"
                    accessibilityLabel={`View ${post.username}'s profile`}
                    onPress={onAuthorPress}
                    style={styles.authorRow}
                >
                    <AvatarWithFrame
                        avatarUrl={post.authorProfile?.avatarUrl}
                        frame={post.authorProfile?.activeFrame}
                        initials={initials}
                        size={44}
                    />
                    <View style={styles.authorCopy}>
                        <View style={styles.authorNameRow}>
                            <Text style={styles.authorName} numberOfLines={1}>
                                {post.username}
                            </Text>
                            <PremiumVerificationTick role={post.authorRole} size={14} />
                        </View>
                        <Text style={styles.authorMeta} numberOfLines={1}>
                            Community post • {formatRelativeTime(post.createdAt)}
                        </Text>
                    </View>
                </TouchableOpacity>

                <View style={styles.headerRight}>
                    <View style={styles.tag}>
                        <Text style={styles.tagText}>{post.title}</Text>
                    </View>

                    {onMore ? (
                        <TouchableOpacity
                            activeOpacity={0.7}
                            accessibilityRole="button"
                            accessibilityLabel="More options"
                            onPress={onMore}
                            style={styles.moreButton}
                            hitSlop={{ top: 8, right: 8, bottom: 8, left: 8 }}
                        >
                            <Ionicons name="ellipsis-horizontal" size={18} color={themeColors.text} />
                        </TouchableOpacity>
                    ) : null}
                </View>
            </View>

            {hasDescription ? (
                <View style={styles.body}>
                    <Text style={styles.description}>{post.description}</Text>
                </View>
            ) : null}

            {post.imageUrl ? (
                <Image
                    source={{ uri: post.imageUrl }}
                    style={styles.media}
                    resizeMode="cover"
                />
            ) : null}

            <View style={styles.socialSummary}>
                <Text style={styles.voteCount}>{formatVotes(post.votes)}</Text>
            </View>

            <View style={styles.actionBar}>
                <TouchableOpacity
                    style={styles.saveButton}
                    onPress={handleSavePress}
                    activeOpacity={0.72}
                    hitSlop={{ top: 6, right: 6, bottom: 6, left: 6 }}
                    accessibilityRole="button"
                    accessibilityLabel="Save post"
                >
                    <Ionicons
                        name={isSaved ? "bookmark" : "bookmark-outline"}
                        size={19}
                        color={isSaved ? themeColors.accent : themeColors.textSecondary}
                    />
                    <Text style={[styles.saveButtonText, isSaved && styles.saveButtonTextActive]}>
                        {isSaved ? "Saved" : "Save"}
                    </Text>
                </TouchableOpacity>

                <View style={styles.voteAction}>
                    {voteControl}
                </View>
            </View>
        </View>
    );
}

const styles = createThemedStyles((colors) => ({
    card: {
        overflow: "hidden",
        borderTopWidth: 1,
        borderBottomWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
    },
    header: {
        minHeight: 68,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 10,
        paddingHorizontal: 14,
        paddingTop: 12,
        paddingBottom: 8,
    },
    authorRow: {
        flex: 1,
        minWidth: 0,
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
    },
    authorCopy: {
        flex: 1,
        minWidth: 0,
    },
    authorNameRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
    },
    authorName: {
        flexShrink: 1,
        color: colors.text,
        fontFamily: fonts.bodyStrong,
        fontSize: 14,
        fontWeight: "900",
    },
    authorMeta: {
        marginTop: 2,
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 11,
    },
    moreButton: {
        width: 30,
        height: 30,
        alignItems: "center",
        justifyContent: "center",
    },
    body: {
        paddingHorizontal: 14,
        paddingTop: 4,
        paddingBottom: 10,
    },
    headerRight: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
    },
    tag: {
        backgroundColor: colors.accentSoft,
        borderWidth: 1,
        borderColor: colors.accentStrong,
        borderRadius: 999,
        paddingHorizontal: 12,
        paddingVertical: 5,
    },
    tagText: {
        color: colors.accent,
        fontFamily: fonts.labelStrong,
        fontSize: 11,
        letterSpacing: 0.4,
        textTransform: "uppercase",
    },
    description: {
        color: colors.textSecondary,
        fontFamily: fonts.body,
        fontSize: 13,
        lineHeight: 19,
    },
    media: {
        width: "100%",
        aspectRatio: 1.35,
        backgroundColor: colors.surfaceMuted,
        borderTopWidth: 1,
        borderBottomWidth: 1,
        borderColor: colors.borderSoft,
    },
    socialSummary: {
        minHeight: 34,
        paddingHorizontal: 14,
        flexDirection: "row",
        alignItems: "center",
    },
    voteCount: {
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 12,
    },
    actionBar: {
        minHeight: 46,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingHorizontal: 10,
        borderTopWidth: 1,
        borderTopColor: colors.borderSoft,
    },
    saveButton: {
        minHeight: 36,
        minWidth: 86,
        paddingHorizontal: 10,
        borderRadius: 8,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
    },
    saveButtonText: {
        color: colors.textSecondary,
        fontFamily: fonts.labelStrong,
        fontSize: 12,
    },
    saveButtonTextActive: {
        color: colors.accent,
    },
    voteAction: {
        minWidth: 42,
        minHeight: 36,
        alignItems: "center",
        justifyContent: "center",
    },
}));
