import type { ReactNode } from "react";
import { Image, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import type { Post } from "../../api/posts";
import { colors as themeColors, createThemedStyles, fonts } from "../../styling/theme";
import PremiumVerificationTick from "../ui/PremiumVerificationTick";
import AvatarWithFrame from "./AvatarWithFrame";
import ProfileBanner from "./ProfileBanner";

type Props = {
    post: Post;
    initials: string;
    /** Primary "like" control (the animated ∞ vote button). */
    voteControl?: ReactNode;
    onAuthorPress?: () => void;
    onComment?: () => void;
    onShare?: () => void;
    onSave?: () => void;
    onMore?: () => void;
};

/** Instagram-style relative timestamp: "just now", "5m", "3h", "2d", "4w". */
const formatRelativeTime = (iso: string) => {
    const then = new Date(iso).getTime();
    if (Number.isNaN(then)) return "";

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

    return new Date(iso).toLocaleDateString();
};

const formatVotes = (votes: number) =>
    `${votes.toLocaleString()} ${votes === 1 ? "vote" : "votes"}`;

export default function PostCardWithAuthorBanner({
    post,
    initials,
    voteControl,
    onAuthorPress,
    onComment,
    onShare,
    onSave,
    onMore,
}: Props) {
    return (
        <View style={styles.card}>
            <ProfileBanner bannerUrl={post.authorProfile?.bannerUrl} height={92}>
                <View style={styles.headerContent}>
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
                            <Text style={styles.postTime}>
                                {formatRelativeTime(post.createdAt)}
                            </Text>
                        </View>
                    </TouchableOpacity>

                    <TouchableOpacity
                        activeOpacity={0.7}
                        accessibilityRole="button"
                        accessibilityLabel="More options"
                        onPress={onMore}
                        style={styles.moreButton}
                        hitSlop={8}
                    >
                        <Ionicons name="ellipsis-horizontal" size={18} color={themeColors.text} />
                    </TouchableOpacity>
                </View>
            </ProfileBanner>

            {post.imageUrl ? (
                <Image
                    source={{ uri: post.imageUrl }}
                    style={styles.media}
                    resizeMode="cover"
                />
            ) : null}

            <View style={styles.body}>
                <Text style={styles.title}>{post.title}</Text>
                <Text style={styles.description}>{post.description}</Text>
            </View>

            <View style={styles.actionBar}>
                <View style={styles.actionsLeft}>
                    {voteControl}
                    <TouchableOpacity
                        style={styles.iconButton}
                        onPress={onComment}
                        activeOpacity={0.7}
                        hitSlop={6}
                        accessibilityRole="button"
                        accessibilityLabel="Comment"
                    >
                        <Ionicons name="chatbubble-outline" size={23} color={themeColors.text} />
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={styles.iconButton}
                        onPress={onShare}
                        activeOpacity={0.7}
                        hitSlop={6}
                        accessibilityRole="button"
                        accessibilityLabel="Share"
                    >
                        <Ionicons name="paper-plane-outline" size={23} color={themeColors.text} />
                    </TouchableOpacity>
                </View>

                <TouchableOpacity
                    style={styles.iconButton}
                    onPress={onSave}
                    activeOpacity={0.7}
                    hitSlop={6}
                    accessibilityRole="button"
                    accessibilityLabel="Save"
                >
                    <Ionicons name="bookmark-outline" size={23} color={themeColors.text} />
                </TouchableOpacity>
            </View>

            <View style={styles.engagement}>
                <Text style={styles.voteCount}>{formatVotes(post.votes)}</Text>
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
    media: {
        width: "100%",
        aspectRatio: 1,
        backgroundColor: colors.surfaceMuted,
    },
    headerContent: {
        minHeight: 92,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 10,
        paddingHorizontal: 14,
        paddingVertical: 12,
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
    postTime: {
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
        paddingHorizontal: 15,
        paddingTop: 14,
        paddingBottom: 12,
    },
    title: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 15,
        lineHeight: 21,
        marginBottom: 6,
    },
    description: {
        color: colors.textSecondary,
        fontFamily: fonts.body,
        fontSize: 13,
        lineHeight: 19,
    },
    actionBar: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderTopWidth: 1,
        borderTopColor: colors.borderSoft,
    },
    actionsLeft: {
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
    },
    iconButton: {
        width: 34,
        height: 34,
        display:"none",
        alignItems: "center",
        justifyContent: "center",
    },
    engagement: {
        paddingHorizontal: 15,
        paddingBottom: 14,
    },
    voteCount: {
        color: colors.text,
        fontFamily: fonts.bodyStrong,
        fontSize: 13,
        fontWeight: "800",
    },
}));
