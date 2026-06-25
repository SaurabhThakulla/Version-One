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

import CreateActionCard, { type CreateActionImage } from "../../components/ui/CreateActionCard";
import NativeAdCard from "../../components/ads/NativeAdCard";
import SmoothScrollView from "../../components/ui/SmoothScrollView";
import { styles } from "../../styling/Page/postsStyles";
import TopToast from "../../components/TopToast";
import PostCardWithAuthorBanner, {
    PostCardSkeleton,
} from "../../components/profile/PostCardWithAuthorBanner";
import { addPost, getPosts, Post, POST_TAGS, votePost } from "../../api/posts";
import { useAuthStore } from "../../store/authStore";
import { colors } from "../../styling/theme";
import { useAdEligibility } from "../../hooks/useAdEligibility";
import { useButtonLock } from "../../hooks/useButtonLock";
import { useDebounce } from "../../hooks/useDebounce";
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
    const token = useAuthStore((state) => state.accessToken);
    const user = useAuthStore((state) => state.user);
    const { isFreeUser } = useAdEligibility();
    const { isPending: isVotePending, runAction: runVoteAction } = useButtonLock();
    const [refreshing, setRefreshing] = useState(false);
    const [searchQuery, setSearchQuery] = useState("");
    const fetchingPostsRef = React.useRef(false);
    const loadingMoreRef = React.useRef(false);

    // Keep the input instant, but defer the list filtering to a debounced
    // value so fast typing doesn't re-filter the whole feed on every keystroke.
    const debouncedSearchQuery = useDebounce(searchQuery, 600);
    const normalizedQuery = debouncedSearchQuery.trim().toLowerCase();
    const visiblePosts = normalizedQuery
        ? fetchedPosts.filter((post) =>
              [post.title, post.description, post.username]
                  .some((field) => field.toLowerCase().includes(normalizedQuery))
          )
        : fetchedPosts;

    useEffect(() => {
        void fetchPostsData();
    }, [token]);

    const fetchPostsData = useCallback(async () => {
        if (!token) {
            setFetching(false);
            return;
        }

        if (fetchingPostsRef.current) {
            return;
        }

        try {
            fetchingPostsRef.current = true;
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
            fetchingPostsRef.current = false;
            setFetching(false);
        }
    }, [token]);

    const fetchMorePosts = useCallback(async () => {
        // Guard: don't fetch if already loading, no more pages, or no cursor.
        // Check the ref (synchronous) so rapid scroll events can't fire several
        // requests with the same cursor before `loadingMore` state updates.
        if (loadingMoreRef.current || loadingMore || !hasNextPage || !nextCursor || !token) return;

        try {
            loadingMoreRef.current = true;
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
            loadingMoreRef.current = false;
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

    const handleCreatePost = async (
        title: string,
        description: string,
        image?: CreateActionImage | null
    ) => {
        if (!token) {
            setToastMsg("You must be logged in to create a post");
            return;
        }

        const now = new Date().toISOString();
        const optimisticPost: Post = {
            id: `temp-${Date.now()}`,
            title: title.trim(),
            description: description.trim(),
            // Preview the local image immediately; the server returns the
            // hosted Cloudinary URL once the refetch reconciles this post.
            imageUrl: image?.uri ?? null,
            userId: user?.id ?? "",
            username: user?.username ?? "You",
            authorRole: user?.role ?? null,
            authorProfile: {
                avatarUrl: null,
                bannerUrl: null,
                activeFrame: null,
            },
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
                ...(image ? { image: image.base64, mimeType: image.mimeType } : {}),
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

    const handleVote = (postId: string) => {
        if (!token) {
            setToastMsg("You must be logged in to vote");
            return;
        }

        if (postId.startsWith("temp-")) {
            setToastMsg("Post is still syncing. Try again in a moment.");
            return;
        }

        if (isVotePending || votingPostId === postId) {
            return;
        }

        void runVoteAction(async () => {
            const previousPosts = fetchedPosts;

            setVotingPostId(postId);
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
        });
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
                            placeholder="Search posts by tag, text, or author..."
                            placeholderTextColor={colors.textSecondary}
                            style={styles.searchInput}
                            value={searchQuery}
                            onChangeText={setSearchQuery}
                            autoCapitalize="none"
                            autoCorrect={false}
                            returnKeyType="search"
                        />
                        {searchQuery.length > 0 ? (
                            <TouchableOpacity
                                onPress={() => setSearchQuery("")}
                                hitSlop={{ top: 8, right: 8, bottom: 8, left: 8 }}
                                accessibilityRole="button"
                                accessibilityLabel="Clear search"
                            >
                                <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
                            </TouchableOpacity>
                        ) : null}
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
                        titleLabel="Tag"
                        titleOptions={POST_TAGS}
                        descriptionLabel="What's on your mind?"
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

                <View style={styles.postsWrapper}>
                    {fetching && fetchedPosts.length === 0 ? (
                        [0, 1, 2].map((item) => (
                            <PostCardSkeleton key={`post-card-skeleton-${item}`} />
                        ))
                    ) : visiblePosts.length === 0 ? (
                        <View style={{ alignItems: "center", paddingVertical: 40 }}>
                            <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
                                {normalizedQuery
                                    ? "No posts match your search."
                                    : "No posts yet. Be the first to share!"}
                            </Text>
                        </View>
                    ) : (
                        visiblePosts.map(function renderFeedItem(post, index) {
                            const initials = getInitials(post.username);
                            const shouldShowNativeAd =
                                isFreeUser && (index + 1) % 6 === 0;

                            return (
                                <React.Fragment key={post.id}>
                                    <PostCardWithAuthorBanner
                                        post={post}
                                        initials={initials}
                                        onAuthorPress={() => openProfile(post)}
                                        voteControl={
                                            <VoteControl
                                                isVoted={post.userVoted}
                                                disabled={isVotePending || votingPostId === post.id}
                                                onPress={() => handleVote(post.id)}
                                            />
                                        }
                                    />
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
