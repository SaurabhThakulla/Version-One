import type { ReactNode } from "react";
import { Text, TouchableOpacity, View } from "react-native";

import type { Post } from "../../api/posts";
import { createThemedStyles, fonts, radii } from "../../styling/theme";
import PremiumVerificationTick from "../ui/PremiumVerificationTick";
import AvatarWithFrame from "./AvatarWithFrame";
import ProfileBanner from "./ProfileBanner";

type Props = {
    post: Post;
    initials: string;
    voteControl?: ReactNode;
    actionsRight?: ReactNode;
    onAuthorPress?: () => void;
};

export default function PostCardWithAuthorBanner({
    post,
    initials,
    voteControl,
    actionsRight,
    onAuthorPress,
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
                            size={42}
                        />
                        <View style={styles.authorCopy}>
                            <View style={styles.authorNameRow}>
                                <Text style={styles.authorName} numberOfLines={1}>
                                    {post.username}
                                </Text>
                                <PremiumVerificationTick role={post.authorRole} size={14} />
                            </View>
                            <Text style={styles.postTime}>
                                {new Date(post.createdAt).toLocaleDateString()}
                            </Text>
                        </View>
                    </TouchableOpacity>

                    <View style={styles.tagBadge}>
                        <Text style={styles.tagText}>Post</Text>
                    </View>
                </View>
            </ProfileBanner>

            <View style={styles.body}>
                <Text style={styles.title}>{post.title}</Text>
                <Text style={styles.description}>{post.description}</Text>

                <View style={styles.footer}>
                    <View style={styles.voteWrap}>
                        {voteControl}
                        <Text style={styles.voteCount}>{post.votes}</Text>
                    </View>
                    <View style={styles.actionsRight}>{actionsRight}</View>
                </View>
            </View>
        </View>
    );
}

const styles = createThemedStyles((colors) => ({
    card: {
        overflow: "hidden",
        borderRadius: radii.card,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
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
        fontSize: 13,
        fontWeight: "900",
    },
    postTime: {
        marginTop: 2,
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 11,
    },
    tagBadge: {
        borderRadius: 8,
        borderWidth: 1,
        borderColor: colors.accentBorder,
        backgroundColor: colors.accentSoft,
        paddingHorizontal: 10,
        paddingVertical: 4,
    },
    tagText: {
        color: colors.accent,
        fontFamily: fonts.labelStrong,
        fontSize: 10,
        fontWeight: "900",
    },
    body: {
        padding: 15,
    },
    title: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 15,
        lineHeight: 21,
        marginBottom: 7,
    },
    description: {
        color: colors.textSecondary,
        fontFamily: fonts.body,
        fontSize: 12,
        lineHeight: 18,
    },
    footer: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
        marginTop: 14,
    },
    voteWrap: {
        flexDirection: "row",
        alignItems: "center",
        borderRadius: 10,
        overflow: "hidden",
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surfaceMuted,
    },
    voteCount: {
        minWidth: 34,
        height: 30,
        paddingHorizontal: 10,
        color: colors.text,
        fontFamily: fonts.bodyStrong,
        fontSize: 12,
        textAlign: "center",
        textAlignVertical: "center",
        borderLeftWidth: 1,
        borderColor: colors.border,
    },
    actionsRight: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
    },
}));
