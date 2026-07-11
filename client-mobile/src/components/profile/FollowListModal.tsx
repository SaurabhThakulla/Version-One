import { useCallback, useEffect, useRef, useState } from "react";
import {
    ActivityIndicator,
    FlatList,
    Modal,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";

import {
    getFollowList,
    unfollowUser,
    type FollowKind,
    type FollowUser,
} from "../../api/follows";
import { useAuthStore } from "../../store/authStore";
import { queryClient } from "../../lib/queryClient";
import { queryKeys } from "../../hooks/queries/queryKeys";
import { createThemedStyles, colors, fonts, radii } from "../../styling/theme";
import AvatarWithFrame from "./AvatarWithFrame";
import PremiumVerificationTick from "../ui/PremiumVerificationTick";

type Props = {
    visible: boolean;
    token: string | null;
    userId: string;
    kind: FollowKind;
    onClose: () => void;
    onUserPress: (user: FollowUser) => void;
};

const getInitials = (username: string) =>
    username.trim().slice(0, 1).toUpperCase() || "U";

const mergeUniqueUsers = (current: FollowUser[], incoming: FollowUser[]) => {
    const usersById = new Map(current.map((user) => [user.userId, user]));
    incoming.forEach((user) => usersById.set(user.userId, user));
    return Array.from(usersById.values());
};

export default function FollowListModal({
    visible,
    token,
    userId,
    kind,
    onClose,
    onUserPress,
}: Props) {
    const [users, setUsers] = useState<FollowUser[]>([]);
    const [nextCursor, setNextCursor] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const [loadingMore, setLoadingMore] = useState(false);
    const [error, setError] = useState(false);
    const [pendingUnfollowId, setPendingUnfollowId] = useState<string | null>(null);
    const inFlightCursorRef = useRef<string | null | undefined>(undefined);
    const currentUserId = useAuthStore((state) => state.user?.id ?? null);
    const canUnfollow = kind === "following" && currentUserId === userId;

    const handleUnfollow = async (targetUserId: string) => {
        if (!token || !canUnfollow || pendingUnfollowId) return;
        setPendingUnfollowId(targetUserId);
        try {
            const response = await unfollowUser(token, targetUserId);
            if (response.success) {
                setUsers((current) => current.filter((user) => user.userId !== targetUserId));
                void queryClient.invalidateQueries({ queryKey: queryKeys.profile });
            }
        } catch {
            // Keep the current list intact when the request fails.
        } finally {
            setPendingUnfollowId(null);
        }
    };

    const load = useCallback(async (cursor?: string | null) => {
        if (!token || !visible) return;
        const requestCursor = cursor ?? null;
        if (inFlightCursorRef.current === requestCursor) return;
        inFlightCursorRef.current = requestCursor;

        cursor ? setLoadingMore(true) : setLoading(true);
        setError(false);
        try {
            const response = await getFollowList(token, userId, kind, cursor);
            setUsers((current) => cursor
                ? mergeUniqueUsers(current, response.users)
                : mergeUniqueUsers([], response.users));
            setNextCursor(response.nextCursor);
        } catch {
            setError(true);
        } finally {
            if (inFlightCursorRef.current === requestCursor) {
                inFlightCursorRef.current = undefined;
            }
            setLoading(false);
            setLoadingMore(false);
        }
    }, [kind, token, userId, visible]);

    useEffect(() => {
        if (!visible) return;
        inFlightCursorRef.current = undefined;
        setUsers([]);
        setNextCursor(null);
        void load(null);
    }, [load, visible]);

    const title = kind === "followers" ? "Followers" : "Following";

    return (
        <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
            <View style={styles.backdrop}>
                <TouchableOpacity style={styles.dismissArea} activeOpacity={1} onPress={onClose} />
                <View style={styles.sheet}>
                    <View style={styles.handle} />
                    <View style={styles.header}>
                        <Text style={styles.title}>{title}</Text>
                        <TouchableOpacity
                            accessibilityRole="button"
                            accessibilityLabel={`Close ${title}`}
                            style={styles.closeButton}
                            onPress={onClose}
                        >
                            <Ionicons name="close" size={22} color={colors.text} />
                        </TouchableOpacity>
                    </View>

                    {loading ? (
                        <View style={styles.centerState}>
                            <ActivityIndicator color={colors.accent} />
                        </View>
                    ) : error ? (
                        <View style={styles.centerState}>
                            <Text style={styles.stateText}>Could not load {title.toLowerCase()}.</Text>
                            <TouchableOpacity style={styles.retryButton} onPress={() => void load(null)}>
                                <Text style={styles.retryText}>Try again</Text>
                            </TouchableOpacity>
                        </View>
                    ) : (
                        <FlatList
                            data={users}
                            keyExtractor={(item) => item.userId}
                            contentContainerStyle={users.length === 0 ? styles.emptyList : styles.list}
                            renderItem={({ item }) => {
                                const isUnfollowing = pendingUnfollowId === item.userId;
                                return (
                                    <View style={styles.userRow}>
                                        <TouchableOpacity
                                            style={styles.userProfileAction}
                                            activeOpacity={0.82}
                                            onPress={() => onUserPress(item)}
                                        >
                                            <AvatarWithFrame
                                                avatarUrl={item.avatarUrl}
                                                frame={item.activeFrame}
                                                initials={getInitials(item.username)}
                                                size={46}
                                            />
                                            <View style={styles.userCopy}>
                                                <View style={styles.nameRow}>
                                                    <Text style={styles.username} numberOfLines={1}>{item.username}</Text>
                                                    <PremiumVerificationTick role={item.role} size={15} />
                                                </View>
                                                <Text style={styles.userHandle} numberOfLines={1}>
                                                    @{item.username.trim().toLowerCase().replace(/\s+/g, "_")}
                                                </Text>
                                            </View>
                                        </TouchableOpacity>
                                        {canUnfollow ? (
                                            <TouchableOpacity
                                                style={styles.unfollowButton}
                                                activeOpacity={0.78}
                                                disabled={Boolean(pendingUnfollowId)}
                                                accessibilityRole="button"
                                                accessibilityLabel={`Unfollow ${item.username}`}
                                                onPress={() => void handleUnfollow(item.userId)}
                                            >
                                                {isUnfollowing ? (
                                                    <ActivityIndicator size="small" color={colors.danger} />
                                                ) : (
                                                    <Text style={styles.unfollowButtonText}>Unfollow</Text>
                                                )}
                                            </TouchableOpacity>
                                        ) : (
                                            <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
                                        )}
                                    </View>
                                );
                            }}
                            ListEmptyComponent={<Text style={styles.stateText}>No {title.toLowerCase()} yet.</Text>}
                            ListFooterComponent={loadingMore ? <ActivityIndicator color={colors.accent} /> : null}
                            onEndReached={() => {
                                if (nextCursor && !loadingMore) void load(nextCursor);
                            }}
                            onEndReachedThreshold={0.5}
                        />
                    )}
                </View>
            </View>
        </Modal>
    );
}

const styles = createThemedStyles((colors) => ({
    backdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.58)" },
    dismissArea: { flex: 1 },
    sheet: {
        minHeight: "55%",
        maxHeight: "82%",
        backgroundColor: colors.background,
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        borderWidth: 1,
        borderColor: colors.border,
        paddingBottom: 24,
    },
    handle: {
        width: 42,
        height: 4,
        alignSelf: "center",
        marginTop: 10,
        borderRadius: 999,
        backgroundColor: colors.border,
    },
    header: {
        minHeight: 58,
        paddingHorizontal: 18,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
    },
    title: { color: colors.text, fontFamily: fonts.heading, fontSize: 18 },
    closeButton: { width: 38, height: 38, alignItems: "center", justifyContent: "center" },
    centerState: { minHeight: 220, alignItems: "center", justifyContent: "center", gap: 12 },
    stateText: { color: colors.textSecondary, fontFamily: fonts.body, fontSize: 13, textAlign: "center" },
    retryButton: {
        paddingHorizontal: 16,
        paddingVertical: 9,
        borderRadius: radii.button,
        backgroundColor: colors.accentSoft,
    },
    retryText: { color: colors.accent, fontFamily: fonts.labelStrong, fontSize: 12 },
    list: { paddingHorizontal: 16, paddingVertical: 8 },
    emptyList: { flexGrow: 1, alignItems: "center", justifyContent: "center", padding: 24 },
    userRow: {
        minHeight: 66,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        borderBottomWidth: 1,
        borderBottomColor: colors.borderSoft,
    },
    userCopy: { flex: 1, minWidth: 0 },
    userProfileAction: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 12 },
    nameRow: { flexDirection: "row", alignItems: "center", gap: 5 },
    username: { flexShrink: 1, color: colors.text, fontFamily: fonts.labelStrong, fontSize: 14 },
    userHandle: { color: colors.textSecondary, fontFamily: fonts.body, fontSize: 11, marginTop: 2 },
    unfollowButton: { minWidth: 76, minHeight: 34, paddingHorizontal: 10, borderRadius: radii.button, borderWidth: 1, borderColor: colors.danger, alignItems: "center", justifyContent: "center" },
    unfollowButtonText: { color: colors.danger, fontFamily: fonts.labelStrong, fontSize: 11 },
}));
