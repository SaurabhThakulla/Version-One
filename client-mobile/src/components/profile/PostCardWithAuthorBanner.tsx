import { useEffect, useState, type ReactNode } from "react";
import { Image, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import type { Post } from "../../api/posts";
import { useThemeStore } from "../../store/themeStore";
import { colors as themeColors, createThemedStyles, fonts, getColors } from "../../styling/theme";
import { SkeletonBlock, SkeletonPulse } from "../ui/Skeleton";
import PremiumVerificationTick from "../ui/PremiumVerificationTick";
import AvatarWithFrame from "./AvatarWithFrame";
import WorkoutPostDetailsModal from "./WorkoutPostDetailsModal";
import PostCommentsModal from "./PostCommentsModal";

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
    /**
     * When provided the save button is controlled by the parent (used by the
     * saved-posts cache). When omitted it falls back to local toggle state.
     */
    isSaved?: boolean;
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

const DEFAULT_MEDIA_ASPECT_RATIO = 1.35;
const MIN_MEDIA_ASPECT_RATIO = 0.65;
const MAX_MEDIA_ASPECT_RATIO = 2;

function PostMedia({ uri }: { uri: string }) {
    const [aspectRatio, setAspectRatio] = useState(DEFAULT_MEDIA_ASPECT_RATIO);

    return (
        <Image
            source={{ uri }}
            style={[styles.media, { aspectRatio }]}
            resizeMode="contain"
            onLoad={(event) => {
                const { width, height } = event.nativeEvent.source;
                if (width > 0 && height > 0) {
                    setAspectRatio(Math.min(
                        MAX_MEDIA_ASPECT_RATIO,
                        Math.max(MIN_MEDIA_ASPECT_RATIO, width / height)
                    ));
                }
            }}
        />
    );
}

export default function PostCardWithAuthorBanner({
    post,
    initials,
    voteControl,
    onAuthorPress,
    onComment,
    onSave,
    onMore,
    isSaved: isSavedProp,
}: Props) {
    const [internalSaved, setInternalSaved] = useState(false);
    const [showWorkoutDetails, setShowWorkoutDetails] = useState(false);
    const [showComments, setShowComments] = useState(false);
    const [commentsCount, setCommentsCount] = useState(post.commentsCount ?? 0);
    const isControlled = isSavedProp !== undefined;
    const isSaved = isControlled ? isSavedProp : internalSaved;
    const colorScheme = useThemeStore((state) => state.scheme);
    const palette = getColors(colorScheme);
    const saveIconColor = isSaved ? palette.text : palette.textMuted;
    const hasDescription = post.description.trim().length > 0;
    const workoutSummary = post.postType === "workout" ? post.workoutSummary : null;
    const handleSavePress = () => {
        if (!isControlled) {
            setInternalSaved((current) => !current);
        }
        onSave?.();
    };

    useEffect(() => {
        setCommentsCount(post.commentsCount ?? 0);
    }, [post.commentsCount]);

    const handleCommentPress = () => {
        if (onComment) {
            onComment();
            return;
        }

        setShowComments(true);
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
                            {post.postType === "workout" ? "Workout post" : "Community post"} • {formatRelativeTime(post.createdAt)}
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

            {workoutSummary ? (
                <View style={styles.workoutSummary}>
                    <View style={styles.workoutMetrics}>
                        <View style={styles.workoutMetric}>
                            <Text style={styles.workoutMetricLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.68}>Time</Text>
                            <Text style={styles.workoutMetricValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.68}>{workoutSummary.durationMinutes} min</Text>
                        </View>
                        <View style={styles.workoutMetric}>
                            <Text style={styles.workoutMetricLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.68}>Volume</Text>
                            <Text style={styles.workoutMetricValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.68}>
                                {workoutSummary.totalVolume.toLocaleString(undefined, { maximumFractionDigits: 1 })} kg
                            </Text>
                        </View>
                        <View style={styles.workoutMetric}>
                            <Text style={styles.workoutMetricLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.68}>Calories</Text>
                            <View style={styles.workoutMetricValueRow}>
                                <Ionicons name="flame" size={18} color="#F5C542" />
                                <Text style={styles.workoutMetricValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.68}>{workoutSummary.caloriesBurned}</Text>
                            </View>
                        </View>
                        <View style={styles.workoutMetric}>
                            <Text style={styles.workoutMetricLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.62}>Exercises</Text>
                            <Text style={styles.workoutMetricValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.68}>{workoutSummary.completedExerciseCount}</Text>
                        </View>
                        <TouchableOpacity
                            style={styles.seeMoreButton}
                            accessibilityRole="button"
                            accessibilityLabel="See full workout log"
                            onPress={() => setShowWorkoutDetails(true)}
                        >
                            <Ionicons name="chevron-forward" size={21} color={palette.text} />
                        </TouchableOpacity>
                    </View>
                </View>
            ) : null}

            {post.imageUrl ? (
                <PostMedia uri={post.imageUrl} />
            ) : null}

            <View style={styles.socialSummary}>
                <Text style={styles.voteCount}>
                    {formatVotes(post.votes)} · {commentsCount.toLocaleString()} {commentsCount === 1 ? "comment" : "comments"}
                </Text>
            </View>

            <View style={styles.actionBar}>
                <View style={styles.labeledAction}>
                    {voteControl}
                    <Text style={styles.actionLabel}>Like</Text>
                </View>
                <TouchableOpacity
                    style={styles.labeledAction}
                    activeOpacity={0.72}
                    accessibilityRole="button"
                    accessibilityLabel="Comment"
                    onPress={handleCommentPress}
                >
                    <Ionicons name="chatbubble-outline" size={19} color={palette.textMuted} />
                    <Text style={styles.actionLabel}>Comment</Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={styles.saveButton}
                    onPress={handleSavePress}
                    activeOpacity={0.72}
                    hitSlop={{ top: 6, right: 6, bottom: 6, left: 6 }}
                    accessibilityRole="button"
                    accessibilityLabel={isSaved ? "Unsave post" : "Save post"}
                >
                    <Ionicons
                        name={isSaved ? "bookmark" : "bookmark-outline"}
                        size={19}
                        color={saveIconColor}
                    />
                    <Text style={[styles.saveButtonText, isSaved && styles.saveButtonTextActive]}>
                        {isSaved ? "Saved" : "Save"}
                    </Text>
                </TouchableOpacity>
            </View>
            {workoutSummary ? (
                <WorkoutPostDetailsModal
                    visible={showWorkoutDetails}
                    postId={post.id}
                    onClose={() => setShowWorkoutDetails(false)}
                />
            ) : null}
            <PostCommentsModal
                visible={showComments}
                postId={post.id}
                initialCount={commentsCount}
                onClose={() => setShowComments(false)}
                onCountChange={setCommentsCount}
            />
        </View>
    );
}

export function PostCardSkeleton({ showMedia = true }: { showMedia?: boolean }) {
    return (
        <SkeletonPulse style={styles.card}>
            <View style={styles.header}>
                <View style={styles.authorRow}>
                    <SkeletonBlock style={styles.skeletonAvatar} radius={999} />
                    <View style={styles.skeletonAuthorCopy}>
                        <SkeletonBlock style={styles.skeletonName} />
                        <SkeletonBlock style={styles.skeletonMeta} />
                    </View>
                </View>
                <View style={styles.headerRight}>
                    <SkeletonBlock style={styles.skeletonTag} radius={999} />
                    <SkeletonBlock style={styles.skeletonIconButton} radius={8} />
                </View>
            </View>

            <View style={styles.body}>
                <SkeletonBlock style={styles.skeletonTextWide} />
                <SkeletonBlock style={styles.skeletonTextMedium} />
            </View>

            {showMedia ? <SkeletonBlock style={styles.skeletonMedia} radius={0} /> : null}

            <View style={styles.socialSummary}>
                <SkeletonBlock style={styles.skeletonVoteCount} />
            </View>

            <View style={styles.actionBar}>
                <SkeletonBlock style={styles.skeletonActionButton} radius={8} />
                <SkeletonBlock style={styles.skeletonVoteButton} radius={8} />
            </View>
        </SkeletonPulse>
    );
}

const styles = createThemedStyles((colors) => ({
    card: {
        overflow: "hidden",
        borderTopWidth: 1,
        borderBottomWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.homeCardSurface,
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
    workoutSummary: {
        paddingHorizontal: 16,
        paddingTop: 16,
        paddingBottom: 18,
        backgroundColor: colors.homeCardSurface,
    },
    workoutMetrics: {
        flexDirection: "row",
        alignItems: "flex-end",
        gap: 8,
    },
    workoutMetric: {
        flex: 1,
        minWidth: 0,
    },
    workoutMetricValue: {
        minWidth: 0,
        marginTop: 5,
        color: colors.text,
        fontFamily: fonts.body,
        fontSize: 16,
        lineHeight: 21,
    },
    workoutMetricLabel: {
        minWidth: 0,
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 11,
    },
    workoutMetricValueRow: {
        minWidth: 0,
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
    },
    seeMoreButton: {
        flexShrink: 0,
        minWidth: 38,
        minHeight: 38,
        aspectRatio: 1,
        borderRadius: 19,
        borderWidth: 2,
        borderColor: colors.borderStrong,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.surfaceMuted,
    },
    media: {
        width: "100%",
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
        minHeight: 50,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-around",
        paddingHorizontal: 6,
        borderTopWidth: 1,
        borderTopColor: colors.borderSoft,
    },
    saveButton: {
        minHeight: 36,
        minWidth: 42,
        paddingHorizontal: 8,
        borderRadius: 8,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
    },
    saveButtonText: {
        color: colors.textMuted,
        fontFamily: fonts.labelStrong,
        fontSize: 12,
    },
    saveButtonTextActive: {
        color: colors.text,
    },
    labeledAction: {
        minWidth: 62,
        minHeight: 36,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 5,
    },
    actionLabel: {
        color: colors.textMuted,
        fontFamily: fonts.labelStrong,
        fontSize: 11,
    },
    skeletonAvatar: {
        width: 44,
        height: 44,
    },
    skeletonAuthorCopy: {
        flex: 1,
        minWidth: 0,
        gap: 7,
    },
    skeletonName: {
        width: "54%",
        height: 13,
    },
    skeletonMeta: {
        width: "72%",
        height: 10,
    },
    skeletonTag: {
        width: 74,
        height: 27,
    },
    skeletonIconButton: {
        width: 30,
        height: 30,
    },
    skeletonTextWide: {
        width: "88%",
        height: 12,
        marginBottom: 8,
    },
    skeletonTextMedium: {
        width: "64%",
        height: 12,
    },
    skeletonMedia: {
        width: "100%",
        aspectRatio: 1.35,
        borderTopWidth: 1,
        borderBottomWidth: 1,
        borderColor: colors.borderSoft,
    },
    skeletonVoteCount: {
        width: 84,
        height: 11,
    },
    skeletonActionButton: {
        width: 86,
        height: 36,
    },
    skeletonVoteButton: {
        width: 42,
        height: 36,
    },
}));
