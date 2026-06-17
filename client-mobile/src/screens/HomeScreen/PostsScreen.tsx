import React, { useState, useEffect, useCallback } from "react";
import { SafeAreaView } from "react-native-safe-area-context";
import {
    Animated,
    Text,
    TextInput,
    TouchableOpacity,
    View,
    ActivityIndicator,
    Easing,
    NativeSyntheticEvent,
    NativeScrollEvent,
    RefreshControl,
} from "react-native";

import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";

import CreateActionCard from "../../components/ui/CreateActionCard";
import NativeAdCard from "../../components/ads/NativeAdCard";
import SmoothScrollView from "../../components/ui/SmoothScrollView";
import { styles } from "../../styling/Page/postsStyles";
import TopToast from "../../components/TopToast";
import PremiumVerificationTick from "../../components/ui/PremiumVerificationTick";
import { addPost, getPosts, Post, votePost } from "../../api/posts";
import { useAuthStore } from "../../store/authStore";
import { colors } from "../../styling/theme";
import { useAdEligibility } from "../../hooks/useAdEligibility";
import { RootStackParamList } from "../../types/types";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

const ACTIVE_VOTE_COLOR = "#38BDF8";
const INACTIVE_VOTE_COLOR = "#FFFFFF";

function VoteControl({
    isVoted,
    disabled,
    onPress,
}: {
    isVoted: boolean;
    disabled: boolean;
    onPress: () => void;
}) {
    const scale = React.useRef(new Animated.Value(isVoted ? 1.08 : 1)).current;

    useEffect(() => {
        if (isVoted) {
            scale.setValue(0.92);
            Animated.sequence([
                Animated.timing(scale, {
                    toValue: 1.28,
                    duration: 130,
                    easing: Easing.out(Easing.quad),
                    useNativeDriver: true,
                }),
                Animated.spring(scale, {
                    toValue: 1.08,
                    friction: 4,
                    tension: 120,
                    useNativeDriver: true,
                }),
            ]).start();
            return;
        }

        Animated.timing(scale, {
            toValue: 1,
            duration: 120,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
        }).start();
    }, [isVoted, scale]);

    return (
        <TouchableOpacity
            style={styles.voteButton}
            onPress={onPress}
            disabled={disabled}
            activeOpacity={0.78}
        >
            <Animated.Text
                style={[
                    styles.voteInfinityMark,
                    {
                        color: isVoted ? ACTIVE_VOTE_COLOR : INACTIVE_VOTE_COLOR,
                        transform: [{ scale }],
                    },
                ]}
            >
                ∞
            </Animated.Text>
        </TouchableOpacity>
    );
}

export default function FeedScreen() {
    const navigation = useNavigation<NavigationProp>();
    const [fetchedPosts, setFetchedPosts] = useState<Post[]>([]);
    const [fetching, setFetching] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [loading, setLoading] = useState(false);
    const [votingPostId, setVotingPostId] = useState<string | null>(null);
    const [nextCursor, setNextCursor] = useState<string | null>(null);
    const [hasNextPage, setHasNextPage] = useState(true);
    const [toastMsg, setToastMsg] = useState<string | null>(null);
    const token = useAuthStore((state) => state.token);
    const user = useAuthStore((state) => state.user);
    const { isFreeUser } = useAdEligibility();
    const [refreshing, setRefreshing] = useState(false);

    useEffect(() => {
        void fetchPostsData();
    }, [token]);

    const fetchPostsData = useCallback(async () => {
        if (!token) {
            setFetching(false);
            return;
        }

        try {
            setFetching(true);
            // Reset pagination state on fresh fetch
            setNextCursor(null);
            setHasNextPage(true);

            const response = await getPosts(token);
            if (response.success) {
                setFetchedPosts(response.posts);
                setNextCursor(response.nextCursor);
                setHasNextPage(response.hasNextPage);
            }
        } catch (error) {
            console.error("Failed to fetch posts:", error);
        } finally {
            setFetching(false);
        }
    }, [token]);

    const fetchMorePosts = useCallback(async () => {
        // Guard: don't fetch if already loading, no more pages, or no cursor
        if (loadingMore || !hasNextPage || !nextCursor || !token) return;

        try {
            setLoadingMore(true);
            const response = await getPosts(token, nextCursor);

            if (response.success) {
                // Append new posts to existing list
                setFetchedPosts(prev => [...prev, ...response.posts]);
                setNextCursor(response.nextCursor);
                setHasNextPage(response.hasNextPage);
            }
        } catch (error) {
            console.error("Failed to fetch more posts:", error);
        } finally {
            setLoadingMore(false);
        }
    }, [loadingMore, hasNextPage, nextCursor, token]);

    const handleRefresh = useCallback(async () => {
        if (refreshing) return;

        try {
            setRefreshing(true);
            await fetchPostsData();
        } finally {
            setRefreshing(false);
        }
    }, [fetchPostsData, refreshing]);

    // Fires when user scrolls — triggers load when 80% down the page
    const handleScroll = useCallback(
        (e: NativeSyntheticEvent<NativeScrollEvent>) => {
            const { layoutMeasurement, contentOffset, contentSize } = e.nativeEvent;

            const percentScrolled =
                (contentOffset.y + layoutMeasurement.height) / contentSize.height;

            if (percentScrolled >= 0.8) {
                fetchMorePosts();
            }
        },
        [fetchMorePosts]
    );

    const handleCreatePost = async (title: string, description: string) => {
        if (!token) {
            setToastMsg("You must be logged in to create a post");
            return;
        }

        const now = new Date().toISOString();
        const optimisticPost: Post = {
            id: `temp-${Date.now()}`,
            title: title.trim(),
            description: description.trim(),
            userId: user?.id ?? "",
            username: user?.username ?? "You",
            authorRole: user?.role ?? null,
            votes: 0,
            score: Number.MAX_SAFE_INTEGER,
            userVoted: false,
            createdAt: now,
            updatedAt: now,
        };

        setFetchedPosts((prev) => [optimisticPost, ...prev]);

        try {
            setLoading(true);
            const response = await addPost(token, {
                title: title.trim(),
                description: description.trim(),
            });

            if (response.success) {
                setToastMsg("Post created successfully!");
                // Backend create endpoint does not return the created post entity.
                // Reconcile optimistic temp ids with server ids after success.
                void fetchPostsData();
            } else {
                setFetchedPosts((prev) => prev.filter((post) => post.id !== optimisticPost.id));
                setToastMsg(response.message || "Failed to create post");
            }
        } catch (error) {
            setFetchedPosts((prev) => prev.filter((post) => post.id !== optimisticPost.id));
            const message = error instanceof Error ? error.message : "Failed to create post";
            setToastMsg(message);
        } finally {
            setLoading(false);
        }
    };

    const getAvatarColor = (username: string) => {
        return colors.accent;
    };

    const getInitials = (username: string) => {
        return username.substring(0, 1).toUpperCase();
    };

    const openProfile = (post: Post) => {
        if (!post.userId || post.id.startsWith("temp-")) return;
        navigation.navigate("UserProfile", {
            userId: post.userId,
            username: post.username,
        });
    };

    const handleVote = async (postId: string) => {
        if (!token) {
            setToastMsg("You must be logged in to vote");
            return;
        }

        if (postId.startsWith("temp-")) {
            setToastMsg("Post is still syncing. Try again in a moment.");
            return;
        }

        if (votingPostId === postId) {
            return;
        }

        const previousPosts = fetchedPosts;

        setFetchedPosts((prevPosts) =>
            prevPosts.map((post) => {
                if (post.id !== postId) {
                    return post;
                }

                return {
                    ...post,
                    userVoted: !post.userVoted,
                    votes: post.userVoted ? post.votes - 1 : post.votes + 1,
                };
            })
        );

        try {
            setVotingPostId(postId);
            const response = await votePost(token, postId);

            if (!response.success) {
                setFetchedPosts(previousPosts);
                setToastMsg(response.message || "Failed to vote");
                return;
            }

            if (typeof response.userVoted === "boolean") {
                const serverUserVoted = response.userVoted;

                setFetchedPosts((prevPosts) =>
                    prevPosts.map((post) => {
                        if (post.id !== postId) {
                            return post;
                        }

                        const voteChange = serverUserVoted === post.userVoted
                            ? 0
                            : serverUserVoted
                                ? 1
                                : -1;

                        return {
                            ...post,
                            userVoted: serverUserVoted,
                            votes: Math.max(post.votes + voteChange, 0),
                        };
                    })
                );
            }
        } catch (error) {
            setFetchedPosts(previousPosts);
            const message = error instanceof Error ? error.message : "Failed to vote";
            setToastMsg(message);
        } finally {
            setVotingPostId(null);
        }
    };

    return (
        <SafeAreaView style={styles.container} edges={["left", "right"]}>
            <View style={styles.backgroundGlowGreen} />
            <View style={styles.backgroundGlowBlue} />
            <TopToast message={toastMsg} onHide={() => setToastMsg(null)} />
            <SmoothScrollView
                contentContainerStyle={styles.scrollContainer}
                onScroll={handleScroll}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() => void handleRefresh()}
                        tintColor={colors.accent}
                        colors={[colors.accent]}
                    />
                }
            >
                <View style={styles.searchWrapper}>
                    <View style={styles.searchBox}>
                        <Ionicons name="search" size={18} color={colors.textSecondary} />
                        <TextInput
                            placeholder="Search workouts, diets, discussions..."
                            placeholderTextColor={colors.textSecondary}
                            style={styles.searchInput}
                        />
                    </View>
                </View>

                <View style={styles.createActionWrap}>
                    <CreateActionCard
                        title="Add Post"
                        description="Share workout progress, questions, meals, and milestone updates from one reusable action card."
                        iconName="message-plus-outline"
                        buttonText="Create Post"
                        eyebrow="Community Post"
                        helperText="Photos, progress, questions"
                        accentColor={colors.accent}
                        onCreate={handleCreatePost}
                        enableImageAttachment={true}
                    />
                </View>

                <View style={styles.sectionHeader}>
                    <Text style={styles.sectionTitle}>Hot Posts</Text>
                    <View style={styles.trendingBadge}>
                        <Text style={styles.trendingText}>
                            {fetching ? "Loading..." : "Trending Now"}
                        </Text>
                    </View>
                </View>

                {fetching && (
                    <View style={{ alignItems: "center", paddingVertical: 20 }}>
                        <ActivityIndicator size="large" color={colors.accent} />
                    </View>
                )}

                <View style={styles.postsWrapper}>
                    {fetchedPosts.length === 0 && !fetching ? (
                        <View style={{ alignItems: "center", paddingVertical: 40 }}>
                            <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
                                No posts yet. Be the first to share!
                            </Text>
                        </View>
                    ) : (
                        fetchedPosts.map(function renderFeedItem(post, index) {
                            const avatarColor = getAvatarColor(post.username);
                            const initials = getInitials(post.username);
                            const shouldShowNativeAd =
                                isFreeUser && (index + 1) % 6 === 0;

                            return (
                                <React.Fragment key={post.id}>
                                    <View style={styles.postCard}>
                                        <View style={styles.postCardShine} />

                                        <View style={styles.postTop}>
                                            <TouchableOpacity
                                                style={styles.authorRow}
                                                onPress={() => openProfile(post)}
                                                activeOpacity={0.7}
                                                accessibilityRole="button"
                                                accessibilityLabel={`View ${post.username}'s profile`}
                                            >
                                                <View style={[styles.avatarBox, { backgroundColor: avatarColor }]}>
                                                    <Text style={styles.avatarText}>{initials}</Text>
                                                </View>
                                                <View>
                                                    <View style={styles.authorNameRow}>
                                                        <Text style={styles.authorName}>{post.username}</Text>
                                                        <PremiumVerificationTick role={post.authorRole} size={14} />
                                                    </View>
                                                    <Text style={styles.postTime}>
                                                        {new Date(post.createdAt).toLocaleDateString()}
                                                    </Text>
                                                </View>
                                            </TouchableOpacity>

                                            <View style={[
                                                styles.tagBadge,
                                                {
                                                    backgroundColor: colors.accentSoft,
                                                    borderColor: colors.accentBorder,
                                                }
                                            ]}>
                                                <Text style={{ color: colors.accent }}>Post</Text>
                                            </View>
                                        </View>

                                        <Text style={styles.postTitle}>{post.title}</Text>
                                        <Text style={styles.postDescription}>{post.description}</Text>

                                        <View style={styles.postBottom}>
                                            <View style={styles.voteRow}>
                                                <VoteControl
                                                    isVoted={post.userVoted}
                                                    disabled={votingPostId === post.id}
                                                    onPress={() => handleVote(post.id)}
                                                />
                                                <Text style={styles.voteCount}>{post.votes}</Text>
                                            </View>

                                            <View style={styles.actionsRight}>
                                                <TouchableOpacity style={styles.actionBtn}>
                                                    <Ionicons name="chatbubble-outline" size={12} color={colors.textSecondary} />
                                                    <Text style={styles.bottomActionText}>0</Text>
                                                </TouchableOpacity>
                                                <TouchableOpacity style={styles.actionBtn}>
                                                    <Ionicons name="arrow-redo-outline" size={12} color={colors.textSecondary} />
                                                    <Text style={styles.bottomActionText}>Share</Text>
                                                </TouchableOpacity>
                                            </View>
                                        </View>
                                    </View>
                                    {shouldShowNativeAd ? (
                                        <NativeAdCard enabled={isFreeUser} />
                                    ) : null}
                                </React.Fragment>
                            );
                        })
                    )}
                </View>

                {/* Footer loader shown while fetching next page */}
                {loadingMore && (
                    <View style={{ alignItems: "center", paddingVertical: 20 }}>
                        <ActivityIndicator size="small" color={colors.accent} />
                    </View>
                )}

                {/* End of feed message */}
                {!hasNextPage && fetchedPosts.length > 0 && (
                    <View style={{ alignItems: "center", paddingVertical: 20 }}>
                        <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                            You're all caught up!
                        </Text>
                    </View>
                )}

            </SmoothScrollView>
        </SafeAreaView>
    );
}
