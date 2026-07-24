import { useEffect, useMemo, useState } from "react";
import {
    ActivityIndicator,
    FlatList,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";
import { useInfiniteQuery, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
    addPostComment,
    deletePostComment,
    editPostComment,
    getPostComments,
    type PostComment,
    type PostCommentsResponse,
} from "../../api/posts";
import { queryKeys } from "../../hooks/queries/queryKeys";
import { useAuthStore } from "../../store/authStore";
import { useThemeStore } from "../../store/themeStore";
import { createThemedStyles, fonts, getColors, radii } from "../../styling/theme";
import type { RootStackParamList } from "../../types/types";
import TopToast from "../TopToast";
import SequencedBottomSheetModal from "../ui/SequencedBottomSheetModal";
import PremiumVerificationTick from "../ui/PremiumVerificationTick";
import AvatarWithFrame from "./AvatarWithFrame";
import PostSafetyActionsModal from "./PostSafetyActionsModal";
import {
    blockUser,
    reportSafetyConcern,
    type SafetyReportReason,
} from "../../api/safety";
import { logAnalyticsEvent } from "../../services/analytics";

type Props = {
    visible: boolean;
    postId: string;
    initialCount: number;
    onClose: () => void;
    onCountChange: (count: number) => void;
};

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;
type CommentsData = InfiniteData<PostCommentsResponse, string | null>;

const getInitials = (username: string) =>
    username.trim().slice(0, 1).toUpperCase() || "U";

const formatRelativeTime = (iso: string) => {
    const timestamp = new Date(iso).getTime();
    if (Number.isNaN(timestamp)) return "now";

    const seconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
    if (seconds < 60) return "now";
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `${days}d`;
    return new Date(iso).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
    });
};

const uniqueComments = (comments: PostComment[]) => {
    const seen = new Set<string>();
    return comments.filter((comment) => {
        if (seen.has(comment.id)) return false;
        seen.add(comment.id);
        return true;
    });
};

const getCommentErrorMessage = (error: unknown, fallback: string) => {
    const responseMessage = (
        error as { response?: { data?: { message?: unknown } } }
    )?.response?.data?.message;

    if (typeof responseMessage === "string" && responseMessage.trim()) {
        return responseMessage;
    }

    return error instanceof Error && error.message ? error.message : fallback;
};

export default function PostCommentsModal({
    visible,
    postId,
    initialCount,
    onClose,
    onCountChange,
}: Props) {
    const token = useAuthStore((state) => state.accessToken);
    const currentUser = useAuthStore((state) => state.user);
    const colorScheme = useThemeStore((state) => state.scheme);
    const palette = getColors(colorScheme);
    const navigation = useNavigation<NavigationProp>();
    const queryClient = useQueryClient();
    const insets = useSafeAreaInsets();
    const [draft, setDraft] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [deletingCommentId, setDeletingCommentId] = useState<string | null>(null);
    const [commentToDelete, setCommentToDelete] = useState<PostComment | null>(null);
    const [safetyComment, setSafetyComment] = useState<PostComment | null>(null);
    const [editingComment, setEditingComment] = useState<PostComment | null>(null);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [safetyMessage, setSafetyMessage] = useState<string | null>(null);
    const commentsQueryKey = queryKeys.postComments(postId);

    const commentsQuery = useInfiniteQuery({
        queryKey: commentsQueryKey,
        queryFn: ({ pageParam }) => getPostComments(token!, postId, pageParam),
        initialPageParam: null as string | null,
        getNextPageParam: (lastPage) => lastPage.nextCursor,
        enabled: visible && Boolean(token) && Boolean(postId),
        staleTime: 15_000,
    });

    const comments = useMemo(
        () => uniqueComments(
            commentsQuery.data?.pages.flatMap((page) => page.comments) ?? []
        ),
        [commentsQuery.data]
    );
    const serverCount = commentsQuery.data?.pages[0]?.commentsCount;
    const commentsCount = serverCount ?? initialCount;

    useEffect(() => {
        if (typeof serverCount === "number") {
            onCountChange(serverCount);
        }
    }, [onCountChange, serverCount]);

    useEffect(() => {
        if (!visible) {
            setDraft("");
            setErrorMessage(null);
            setCommentToDelete(null);
            setSafetyComment(null);
            setEditingComment(null);
        }
    }, [visible]);

    const updateCachedComments = (
        update: (comments: PostComment[]) => PostComment[],
        nextCount: number
    ) => {
        queryClient.setQueryData<CommentsData>(commentsQueryKey, (current) => {
            if (!current || current.pages.length === 0) return current;

            return {
                ...current,
                pages: current.pages.map((page, index) => ({
                    ...page,
                comments: update(page.comments),
                    commentsCount: nextCount,
                })),
            };
        });
        onCountChange(nextCount);
        void queryClient.invalidateQueries({ queryKey: queryKeys.postsFeed("all") });
        void queryClient.invalidateQueries({ queryKey: queryKeys.postsFeed("following") });
        void queryClient.invalidateQueries({ queryKey: queryKeys.profile });
    };

    const handleSubmit = async () => {
        const content = draft.trim();
        if (!token || !content || submitting) return;

        setSubmitting(true);
        setErrorMessage(null);
        try {
            if (editingComment) {
                const response = await editPostComment(token, postId, editingComment.id, content);
                const updatedComment = response.comment;
                if (!updatedComment) {
                    throw new Error(response.message || "Could not update comment");
                }

                setDraft("");
                setEditingComment(null);
                updateCachedComments(
                    (current) => current.map((comment) =>
                        comment.id === updatedComment.id ? updatedComment : comment
                    ),
                    response.commentsCount
                );
            } else {
                const response = await addPostComment(token, postId, content);
                const createdComment = response.comment;
                if (!createdComment) {
                    throw new Error(response.message || "Could not add comment");
                }

                setDraft("");
                updateCachedComments(
                    (current) => [
                        createdComment,
                        ...current.filter((comment) => comment.id !== createdComment.id),
                    ],
                    response.commentsCount
                );
            }
        } catch (error) {
            setErrorMessage(getCommentErrorMessage(
                error,
                editingComment ? "Could not update comment" : "Could not add comment"
            ));
        } finally {
            setSubmitting(false);
        }
    };

    const handleDelete = async (comment: PostComment) => {
        if (!token || deletingCommentId) return;

        setDeletingCommentId(comment.id);
        setErrorMessage(null);
        try {
            const response = await deletePostComment(token, postId, comment.id);
            updateCachedComments(
                (current) => current.filter((item) => item.id !== comment.id),
                response.commentsCount
            );
        } catch (error) {
            setErrorMessage(getCommentErrorMessage(error, "Could not delete comment"));
        } finally {
            setDeletingCommentId(null);
        }
    };

    const openCommentAuthor = (comment: PostComment) => {
        onClose();
        setTimeout(() => {
            navigation.navigate("UserProfile", {
                userId: comment.userId,
                username: comment.username,
            });
        }, 280);
    };

    const submitCommentReport = async (
        comment: PostComment,
        reason: SafetyReportReason
    ) => {
        if (!token) return;
        try {
            const response = await reportSafetyConcern(token, {
                targetType: "comment",
                targetId: comment.id,
                reason,
            });
            setSafetyMessage(response.message || "Report submitted for review.");
            void logAnalyticsEvent("safety_report_submitted", {
                target_type: "comment",
                reason,
            });
        } catch (error) {
            setSafetyMessage(getCommentErrorMessage(error, "Could not submit report."));
        }
    };

    const blockCommentAuthor = async (comment: PostComment) => {
        if (!token) return;
        try {
            await blockUser(token, comment.userId);
            queryClient.removeQueries({ queryKey: queryKeys.posts });
            void queryClient.invalidateQueries({ queryKey: queryKeys.profile });
            setSafetyMessage(`${comment.username} has been blocked.`);
            void logAnalyticsEvent("user_blocked", { source: "comments" });
            onClose();
        } catch (error) {
            setSafetyMessage(getCommentErrorMessage(error, "Could not block user."));
        }
    };

    const openCommentSafetyActions = (comment: PostComment) => {
        setSafetyComment(comment);
    };

    return (
        <>
            <SequencedBottomSheetModal
                visible={visible}
                onClose={onClose}
                sheetStyle={styles.sheet}
                backdropColor="rgba(0,0,0,0.62)"
                avoidKeyboard
            >
                {(closeSheet) => (
                    <>
                        <View style={styles.handle} />
                        <View style={styles.header}>
                            <View>
                                <Text style={styles.title}>Comments</Text>
                                <Text style={styles.countLabel}>
                                    {commentsCount.toLocaleString()} {commentsCount === 1 ? "comment" : "comments"}
                                </Text>
                            </View>
                            <TouchableOpacity
                                style={styles.closeButton}
                                accessibilityRole="button"
                                accessibilityLabel="Close comments"
                                onPress={closeSheet}
                            >
                                <Ionicons name="close" size={23} color={palette.text} />
                            </TouchableOpacity>
                        </View>

                        {commentsQuery.isLoading ? (
                            <View style={styles.centerState}>
                                <ActivityIndicator color={palette.accent} />
                            </View>
                        ) : commentsQuery.isError ? (
                            <View style={styles.centerState}>
                                <Text style={styles.stateText}>Could not load comments.</Text>
                                <TouchableOpacity
                                    style={styles.retryButton}
                                    onPress={() => void commentsQuery.refetch()}
                                >
                                    <Text style={styles.retryText}>Try again</Text>
                                </TouchableOpacity>
                            </View>
                        ) : (
                            <FlatList
                                style={styles.list}
                                contentContainerStyle={
                                    comments.length === 0 ? styles.emptyList : styles.listContent
                                }
                                data={comments}
                                keyExtractor={(comment) => comment.id}
                                keyboardShouldPersistTaps="handled"
                                renderItem={({ item }) => (
                                    <View style={styles.commentRow}>
                                        <TouchableOpacity
                                            activeOpacity={0.8}
                                            onPress={() => openCommentAuthor(item)}
                                            accessibilityRole="button"
                                            accessibilityLabel={`View ${item.username}'s profile`}
                                        >
                                            <AvatarWithFrame
                                                avatarUrl={item.authorProfile.avatarUrl}
                                                frame={item.authorProfile.activeFrame}
                                                initials={getInitials(item.username)}
                                                size={40}
                                            />
                                        </TouchableOpacity>
                                        <View style={styles.commentBody}>
                                            <View style={styles.commentHeader}>
                                                <TouchableOpacity
                                                    activeOpacity={0.8}
                                                    style={styles.nameAction}
                                                    onPress={() => openCommentAuthor(item)}
                                                >
                                                    <Text style={styles.username} numberOfLines={1}>
                                                        {item.username}
                                                    </Text>
                                                    <PremiumVerificationTick role={item.authorRole} size={14} />
                                                    <Text style={styles.timeLabel}>
                                                        {formatRelativeTime(item.createdAt)}
                                                    </Text>
                                                </TouchableOpacity>
                                                <View style={styles.commentActions}>
                                                    <TouchableOpacity
                                                        style={styles.deleteButton}
                                                        accessibilityRole="button"
                                                        accessibilityLabel="Comment options"
                                                        disabled={Boolean(deletingCommentId)}
                                                        onPress={() => openCommentSafetyActions(item)}
                                                    >
                                                        {deletingCommentId === item.id ? (
                                                            <ActivityIndicator size="small" color={palette.danger} />
                                                        ) : (
                                                            <Ionicons
                                                                name="ellipsis-horizontal"
                                                                size={17}
                                                                color={palette.textMuted}
                                                            />
                                                        )}
                                                    </TouchableOpacity>
                                                </View>
                                            </View>
                                            <Text style={styles.commentText}>{item.content}</Text>
                                        </View>
                                    </View>
                                )}
                                ListEmptyComponent={(
                                    <View style={styles.emptyState}>
                                        <Ionicons
                                            name="chatbubbles-outline"
                                            size={30}
                                            color={palette.textMuted}
                                        />
                                        <Text style={styles.emptyTitle}>No comments yet</Text>
                                        <Text style={styles.stateText}>Start the conversation.</Text>
                                    </View>
                                )}
                                ListFooterComponent={
                                    commentsQuery.isFetchingNextPage
                                        ? <ActivityIndicator style={styles.footerLoader} color={palette.accent} />
                                        : null
                                }
                                onEndReached={() => {
                                    if (commentsQuery.hasNextPage && !commentsQuery.isFetchingNextPage) {
                                        void commentsQuery.fetchNextPage();
                                    }
                                }}
                                onEndReachedThreshold={0.45}
                            />
                        )}

                        {errorMessage ? (
                            <Text style={styles.errorText}>{errorMessage}</Text>
                        ) : null}

                        <View style={[styles.composer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
                            <AvatarWithFrame
                                avatarUrl={null}
                                frame={null}
                                initials={getInitials(currentUser?.username ?? "You")}
                                size={34}
                            />
                            {editingComment ? (
                                <TouchableOpacity
                                    style={styles.stopEditingButton}
                                    accessibilityRole="button"
                                    accessibilityLabel="Cancel comment editing"
                                    onPress={() => {
                                        setEditingComment(null);
                                        setDraft("");
                                    }}
                                >
                                    <Ionicons name="close" size={17} color={palette.textSecondary} />
                                </TouchableOpacity>
                            ) : null}
                            <View style={styles.inputWrap}>
                                <TextInput
                                    style={styles.input}
                                    value={draft}
                                    onChangeText={setDraft}
                                    placeholder={editingComment ? "Edit your comment..." : "Add a comment..."}
                                    placeholderTextColor={palette.textMuted}
                                    multiline
                                    maxLength={500}
                                    accessibilityLabel="Comment text"
                                />
                                {draft.length >= 450 ? (
                                    <Text style={styles.characterCount}>{draft.length}/500</Text>
                                ) : null}
                            </View>
                            <TouchableOpacity
                                style={[
                                    styles.sendButton,
                                    (!draft.trim() || submitting) && styles.sendButtonDisabled,
                                ]}
                                activeOpacity={0.8}
                                disabled={!draft.trim() || submitting}
                                accessibilityRole="button"
                                accessibilityLabel="Post comment"
                                onPress={() => void handleSubmit()}
                            >
                                {submitting ? (
                                    <ActivityIndicator size="small" color={palette.onAccent} />
                                ) : (
                                <Ionicons name={editingComment ? "checkmark" : "arrow-up"} size={20} color={palette.onAccent} />
                                )}
                            </TouchableOpacity>
                        </View>
                    </>
                )}
            </SequencedBottomSheetModal>

            <PostSafetyActionsModal
                visible={Boolean(safetyComment)}
                username={safetyComment?.username ?? "user"}
                target="comment"
                onClose={() => setSafetyComment(null)}
                onEdit={
                    safetyComment?.userId === currentUser?.id
                        ? () => {
                            if (!safetyComment) return;
                            setEditingComment(safetyComment);
                            setDraft(safetyComment.content);
                        }
                        : undefined
                }
                onDelete={
                    safetyComment?.canDelete
                        ? () => setCommentToDelete(safetyComment)
                        : undefined
                }
                onReport={
                    safetyComment?.userId !== currentUser?.id
                        ? (reason) => {
                            if (safetyComment) void submitCommentReport(safetyComment, reason);
                        }
                        : undefined
                }
                onBlock={
                    safetyComment?.userId !== currentUser?.id
                        ? () => {
                            if (safetyComment) void blockCommentAuthor(safetyComment);
                        }
                        : undefined
                }
            />

            <TopToast
                title={commentToDelete ? "Delete comment?" : undefined}
                message={commentToDelete ? "This comment will be removed permanently." : safetyMessage}
                onHide={() => {
                    setCommentToDelete(null);
                    setSafetyMessage(null);
                }}
                actions={commentToDelete ? [
                    {
                        label: "Cancel",
                        variant: "secondary",
                        onPress: () => setCommentToDelete(null),
                    },
                    {
                        label: "Delete",
                        variant: "danger",
                        onPress: () => void handleDelete(commentToDelete),
                    },
                ] : undefined}
            />
        </>
    );
}

const styles = createThemedStyles((colors) => ({
    sheet: {
        width: "100%",
        height: "82%",
        backgroundColor: colors.background,
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        borderWidth: 1,
        borderColor: colors.border,
        overflow: "hidden",
    },
    handle: {
        width: 42,
        height: 4,
        alignSelf: "center",
        marginTop: 10,
        borderRadius: 999,
        backgroundColor: colors.borderStrong,
    },
    header: {
        minHeight: 64,
        paddingHorizontal: 18,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
    },
    title: { color: colors.text, fontFamily: fonts.heading, fontSize: 18 },
    countLabel: { marginTop: 2, color: colors.textMuted, fontFamily: fonts.body, fontSize: 11 },
    closeButton: { width: 38, height: 38, alignItems: "center", justifyContent: "center" },
    list: { flex: 1 },
    listContent: { paddingHorizontal: 16, paddingVertical: 6 },
    emptyList: { flexGrow: 1 },
    centerState: { flex: 1, minHeight: 220, alignItems: "center", justifyContent: "center", gap: 12 },
    stateText: { color: colors.textMuted, fontFamily: fonts.body, fontSize: 13, textAlign: "center" },
    retryButton: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: radii.button, backgroundColor: colors.accentSoft },
    retryText: { color: colors.accent, fontFamily: fonts.labelStrong, fontSize: 12 },
    commentRow: {
        flexDirection: "row",
        alignItems: "flex-start",
        gap: 10,
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: colors.borderSoft,
    },
    commentBody: { flex: 1, minWidth: 0 },
    commentHeader: { minHeight: 24, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
    nameAction: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 5 },
    username: { flexShrink: 1, color: colors.text, fontFamily: fonts.labelStrong, fontSize: 13 },
    timeLabel: { color: colors.textMuted, fontFamily: fonts.body, fontSize: 10 },
    deleteButton: { width: 30, height: 30, alignItems: "center", justifyContent: "center" },
    commentActions: { flexDirection: "row", alignItems: "center" },
    commentText: { color: colors.textSecondary, fontFamily: fonts.body, fontSize: 13, lineHeight: 19, paddingRight: 6 },
    emptyState: { flex: 1, alignItems: "center", justifyContent: "center", gap: 7, paddingHorizontal: 28 },
    emptyTitle: { color: colors.text, fontFamily: fonts.heading, fontSize: 15 },
    footerLoader: { marginVertical: 16 },
    errorText: { color: colors.danger, fontFamily: fonts.body, fontSize: 11, paddingHorizontal: 16, paddingVertical: 6 },
    composer: {
        paddingTop: 10,
        paddingHorizontal: 12,
        flexDirection: "row",
        alignItems: "flex-end",
        gap: 9,
        borderTopWidth: 1,
        borderTopColor: colors.border,
        backgroundColor: colors.elevated,
    },
    stopEditingButton: { width: 28, height: 34, alignItems: "center", justifyContent: "center" },
    inputWrap: {
        flex: 1,
        minHeight: 42,
        maxHeight: 110,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 18,
        backgroundColor: colors.surface,
        paddingHorizontal: 12,
        paddingVertical: 8,
    },
    input: { minHeight: 22, maxHeight: 76, color: colors.text, fontFamily: fonts.body, fontSize: 13, padding: 0 },
    characterCount: { marginTop: 3, color: colors.textMuted, fontFamily: fonts.body, fontSize: 9, textAlign: "right" },
    sendButton: {
        width: 38,
        height: 38,
        borderRadius: 19,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.accent,
    },
    sendButtonDisabled: { opacity: 0.45 },
}));
