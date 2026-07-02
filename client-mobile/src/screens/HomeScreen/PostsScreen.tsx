import React, { useState, useEffect, useCallback, useMemo } from "react";
import { SafeAreaView } from "react-native-safe-area-context";
import {
    Animated,
    Text,
    TextInput,
    TouchableOpacity,
    View,
    ActivityIndicator,
    Easing,
    RefreshControl,
    FlatList,
    type ListRenderItemInfo,
} from "react-native";
import {
    useInfiniteQuery,
    useQueryClient,
    type InfiniteData,
} from "@tanstack/react-query";

import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";

import CreateActionCard, { type CreateActionImage } from "../../components/ui/CreateActionCard";
import NativeAdCard from "../../components/ads/NativeAdCard";
import { styles } from "../../styling/Page/postsStyles";
import TopToast from "../../components/TopToast";
import { PostCardSkeleton } from "../../components/profile/PostCardWithAuthorBanner";
import SavablePostCard from "../../components/profile/SavablePostCard";
import AvatarWithFrame from "../../components/profile/AvatarWithFrame";
import {
    addPost,
    getPosts,
    getStreakStories,
    POST_TAGS,
    votePost,
    type Post,
    type PostsResponse,
    type StreakStoriesResponse,
    type StreakStory,
} from "../../api/posts";
import { useAuthStore } from "../../store/authStore";
import { useSavedPostsStore } from "../../store/savedPostsStore";
import { colors } from "../../styling/theme";
import { useAdEligibility } from "../../hooks/useAdEligibility";
import { useButtonLock } from "../../hooks/useButtonLock";
import { useDebounce } from "../../hooks/useDebounce";
import { queryKeys } from "../../hooks/queries/queryKeys";
import type { RootStackParamList } from "../../types/types";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

const ACTIVE_VOTE_COLOR = "#38BDF8";
const INACTIVE_VOTE_COLOR = "#FFFFFF";

type PostsInfiniteData = InfiniteData<PostsResponse, string | null>;
type StreakStoriesInfiniteData = InfiniteData<StreakStoriesResponse, string | null>;

const STORY_CARD_WIDTH = 82;

const getInitials = (username: string) => username.substring(0, 1).toUpperCase();

const createOptimisticPostsPage = (post: Post): PostsResponse => ({
    success: true,
    message: "Fetched posts",
    posts: [post],
    nextCursor: null,
    hasNextPage: false,
});

const prependPostToPages = (
    data: PostsInfiniteData | undefined,
    post: Post
): PostsInfiniteData => {
    if (!data || data.pages.length === 0) {
        return {
            pages: [createOptimisticPostsPage(post)],
            pageParams: [null],
        };
    }

    const firstPage = data.pages[0]!;
    const restPages = data.pages.slice(1);

    return {
        ...data,
        pages: [
            {
                ...firstPage,
                posts: [post, ...firstPage.posts],
            },
            ...restPages,
        ],
    };
};

const removePostFromPages = (
    data: PostsInfiniteData | undefined,
    postId: string
): PostsInfiniteData | undefined => {
    if (!data) return data;

    return {
        ...data,
        pages: data.pages.map((page) => ({
            ...page,
            posts: page.posts.filter((post) => post.id !== postId),
        })),
    };
};

const updatePostInPages = (
    data: PostsInfiniteData | undefined,
    postId: string,
    updatePost: (post: Post) => Post
): PostsInfiniteData | undefined => {
    if (!data) return data;

    return {
        ...data,
        pages: data.pages.map((page) => ({
            ...page,
            posts: page.posts.map((post) => (
                post.id === postId ? updatePost(post) : post
            )),
        })),
    };
};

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

const StreakStoryCard = React.memo(function StreakStoryCard({
    story,
    onPress,
}: {
    story: StreakStory;
    onPress: (story: StreakStory) => void;
}) {
    return (
        <TouchableOpacity
            activeOpacity={0.84}
            style={styles.storyCard}
            onPress={() => onPress(story)}
        >
            <View style={styles.storyAvatarRing}>
                <AvatarWithFrame
                    avatarUrl={story.avatarUrl}
                    frame={story.activeFrame}
                    initials={getInitials(story.username)}
                    size={54}
                />
            </View>
            <Text style={styles.storyName} numberOfLines={1}>
                {story.username}
            </Text>
            <View style={styles.storyStreakPill}>
                <Ionicons name="flame" size={11} color={colors.warning} />
                <Text style={styles.storyStreakText}>{story.currentStreak}</Text>
            </View>
        </TouchableOpacity>
    );
});

export default function FeedScreen() {
    const navigation = useNavigation<NavigationProp>();
    const queryClient = useQueryClient();
    const [votingPostId, setVotingPostId] = useState<string | null>(null);
    const [toastMsg, setToastMsg] = useState<string | null>(null);
    const [storySeed, setStorySeed] = useState(() => `${Date.now()}-${Math.random()}`);
    const token = useAuthStore((state) => state.accessToken);
    const user = useAuthStore((state) => state.user);
    const hydrateSavedPosts = useSavedPostsStore((state) => state.hydrate);
    const { isFreeUser } = useAdEligibility();

    useEffect(() => {
        void hydrateSavedPosts(user?.id ?? null);
    }, [hydrateSavedPosts, user?.id]);
    const { isPending: isVotePending, runAction: runVoteAction } = useButtonLock();
    const [searchQuery, setSearchQuery] = useState("");
    const {
        data: postsData,
        fetchNextPage,
        hasNextPage,
        isFetchingNextPage,
        isLoading,
        isRefetching,
        refetch,
    } = useInfiniteQuery<
        PostsResponse,
        Error,
        PostsInfiniteData,
        typeof queryKeys.posts,
        string | null
    >({
        queryKey: queryKeys.posts,
        enabled: Boolean(token),
        initialPageParam: null,
        queryFn: ({ pageParam }) => {
            if (!token) {
                throw new Error("Missing auth token");
            }

            return getPosts(token, pageParam);
        },
        getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    });

    const {
        data: streakStoriesData,
        fetchNextPage: fetchNextStreakStoriesPage,
        hasNextPage: hasNextStreakStoriesPage,
        isFetchingNextPage: isFetchingNextStreakStoriesPage,
        isLoading: isStreakStoriesLoading,
    } = useInfiniteQuery<
        StreakStoriesResponse,
        Error,
        StreakStoriesInfiniteData,
        readonly ["posts", "streak-stories", string],
        string | null
    >({
        queryKey: ["posts", "streak-stories", storySeed] as const,
        enabled: Boolean(token),
        initialPageParam: null,
        queryFn: ({ pageParam }) => {
            if (!token) {
                throw new Error("Missing auth token");
            }

            return getStreakStories(token, pageParam, storySeed);
        },
        getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    });

    const fetchedPosts = useMemo(
        () => postsData?.pages.flatMap((page) => page.posts) ?? [],
        [postsData]
    );
    const streakStories = useMemo(
        () => streakStoriesData?.pages.flatMap((page) => page.stories) ?? [],
        [streakStoriesData]
    );

    // Keep the input instant, but defer the list filtering to a debounced
    // value so fast typing doesn't re-filter the whole feed on every keystroke.
    const debouncedSearchQuery = useDebounce(searchQuery, 600);
    const normalizedQuery = debouncedSearchQuery.trim().toLowerCase();
    const visiblePosts = useMemo(
        () => (
            normalizedQuery
                ? fetchedPosts.filter((post) =>
                      [post.title, post.description, post.username]
                          .some((field) => field.toLowerCase().includes(normalizedQuery))
                  )
                : fetchedPosts
        ),
        [fetchedPosts, normalizedQuery]
    );

    const handleRefresh = useCallback(async () => {
        if (!token) return;

        setStorySeed(`${Date.now()}-${Math.random()}`);
        await refetch();
    }, [refetch, token]);

    const handleEndReached = useCallback(() => {
        if (!hasNextPage || isFetchingNextPage || isLoading) {
            return;
        }

        void fetchNextPage();
    }, [fetchNextPage, hasNextPage, isFetchingNextPage, isLoading]);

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

        await queryClient.cancelQueries({ queryKey: queryKeys.posts });
        queryClient.setQueryData<PostsInfiniteData>(
            queryKeys.posts,
            (currentData) => prependPostToPages(currentData, optimisticPost)
        );

        try {
            const response = await addPost(token, {
                title: title.trim(),
                description: description.trim(),
                ...(image ? { image: image.base64, mimeType: image.mimeType } : {}),
            });

            if (response.success) {
                setToastMsg("Post created successfully!");
                // Backend create endpoint does not return the created post entity.
                // Reconcile optimistic temp ids with server ids after success.
                void refetch();
            } else {
                queryClient.setQueryData<PostsInfiniteData>(
                    queryKeys.posts,
                    (currentData) => removePostFromPages(currentData, optimisticPost.id)
                );
                setToastMsg(response.message || "Failed to create post");
            }
        } catch (error) {
            queryClient.setQueryData<PostsInfiniteData>(
                queryKeys.posts,
                (currentData) => removePostFromPages(currentData, optimisticPost.id)
            );
            const message = error instanceof Error ? error.message : "Failed to create post";
            setToastMsg(message);
        }
    };

    const openProfile = (post: Post) => {
        if (!post.userId || post.id.startsWith("temp-")) return;
        navigation.navigate("UserProfile", {
            userId: post.userId,
            username: post.username,
        });
    };

    const openStoryProfile = useCallback((story: StreakStory) => {
        navigation.navigate("UserProfile", {
            userId: story.userId,
            username: story.username,
        });
    }, [navigation]);

    const handleStreakStoriesEndReached = useCallback(() => {
        if (!hasNextStreakStoriesPage || isFetchingNextStreakStoriesPage || isStreakStoriesLoading) {
            return;
        }

        void fetchNextStreakStoriesPage();
    }, [
        fetchNextStreakStoriesPage,
        hasNextStreakStoriesPage,
        isFetchingNextStreakStoriesPage,
        isStreakStoriesLoading,
    ]);

    const renderStreakStory = useCallback(
        ({ item }: ListRenderItemInfo<StreakStory>) => (
            <StreakStoryCard story={item} onPress={openStoryProfile} />
        ),
        [openStoryProfile]
    );

    const renderStreakStoriesFooter = useCallback(
        () => (
            isFetchingNextStreakStoriesPage ? (
                <View style={styles.storyLoadingCard}>
                    <ActivityIndicator size="small" color={colors.accent} />
                </View>
            ) : null
        ),
        [isFetchingNextStreakStoriesPage]
    );

    const getStreakStoryLayout = useCallback(
        (_: ArrayLike<StreakStory> | null | undefined, index: number) => ({
            length: STORY_CARD_WIDTH,
            offset: STORY_CARD_WIDTH * index,
            index,
        }),
        []
    );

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
            const previousPostsData = queryClient.getQueryData<PostsInfiniteData>(queryKeys.posts);

            await queryClient.cancelQueries({ queryKey: queryKeys.posts });
            setVotingPostId(postId);
            queryClient.setQueryData<PostsInfiniteData>(
                queryKeys.posts,
                (currentData) => updatePostInPages(currentData, postId, (post) => ({
                    ...post,
                    userVoted: !post.userVoted,
                    votes: post.userVoted ? post.votes - 1 : post.votes + 1,
                }))
            );

            try {
                const response = await votePost(token, postId);

                if (!response.success) {
                    queryClient.setQueryData(queryKeys.posts, previousPostsData);
                    setToastMsg(response.message || "Failed to vote");
                    return;
                }

                if (typeof response.userVoted === "boolean") {
                    const serverUserVoted = response.userVoted;

                    queryClient.setQueryData<PostsInfiniteData>(
                        queryKeys.posts,
                        (currentData) => updatePostInPages(currentData, postId, (post) => {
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
                queryClient.setQueryData(queryKeys.posts, previousPostsData);
                const message = error instanceof Error ? error.message : "Failed to vote";
                setToastMsg(message);
            } finally {
                setVotingPostId(null);
            }
        });
    };

    const isInitialLoading = isLoading && fetchedPosts.length === 0;
    const refreshing = isRefetching && !isFetchingNextPage;

    const renderListHeader = () => (
        <>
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

            <View style={styles.storiesSection}>
                <View style={styles.storiesHeader}>
                    <View>
                        <Text style={styles.sectionTitle}>Streaks</Text>
                    </View>
                    <CreateActionCard
                        title="Add Post"
                        description="Share workout progress, questions, meals, and milestone updates from one reusable action card."
                        iconName="message-plus-outline"
                        variant="post"
                        avatarLabel={getInitials(user?.username ?? "You")}
                        composerPlaceholder="Share something with the community..."
                        buttonText="Create Post"
                        eyebrow="Community Post"
                        helperText="Photos, progress, questions"
                        titleLabel="Tag"
                        titleOptions={POST_TAGS}
                        descriptionLabel="What's on your mind?"
                        accentColor={colors.accent}
                        onCreate={handleCreatePost}
                        enableImageAttachment={true}
                        renderTrigger={(openModal) => (
                            <TouchableOpacity
                                accessibilityRole="button"
                                accessibilityLabel="Create post"
                                activeOpacity={0.84}
                                style={styles.smallPostButton}
                                onPress={openModal}
                            >
                                <Ionicons name="add" size={18} color={colors.text} />
                                <Text style={styles.smallPostButtonText}>Post</Text>
                            </TouchableOpacity>
                        )}
                    />
                </View>
                {isStreakStoriesLoading && streakStories.length === 0 ? (
                    <View style={styles.storiesSkeletonRow}>
                        {[0, 1, 2, 3, 4].map((item) => (
                            <View key={`story-skeleton-${item}`} style={styles.storySkeleton} />
                        ))}
                    </View>
                ) : streakStories.length > 0 ? (
                    <FlatList
                        horizontal
                        data={streakStories}
                        keyExtractor={(story) => story.userId}
                        renderItem={renderStreakStory}
                        ListFooterComponent={renderStreakStoriesFooter}
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.storiesRail}
                        onEndReached={handleStreakStoriesEndReached}
                        onEndReachedThreshold={0.65}
                        getItemLayout={getStreakStoryLayout}
                        initialNumToRender={5}
                        maxToRenderPerBatch={5}
                        windowSize={3}
                        removeClippedSubviews
                    />
                ) : null}
            </View>

            <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Hot Posts</Text>
                <View style={styles.trendingBadge}>
                    <Text style={styles.trendingText}>
                        {isInitialLoading ? "Loading..." : "Trending Now"}
                    </Text>
                </View>
            </View>
        </>
    );

    const renderPostItem = ({ item, index }: ListRenderItemInfo<Post>) => {
        const shouldShowNativeAd = isFreeUser && (index + 1) % 6 === 0;

        return (
            <View style={styles.feedItem}>
                <SavablePostCard
                    post={item}
                    initials={getInitials(item.username)}
                    onAuthorPress={() => openProfile(item)}
                    onToggleSaved={(saved) =>
                        setToastMsg(saved ? "Saved to your collection" : "Removed from saved")
                    }
                    voteControl={
                        <VoteControl
                            isVoted={item.userVoted}
                            disabled={isVotePending || votingPostId === item.id}
                            onPress={() => handleVote(item.id)}
                        />
                    }
                />
                {shouldShowNativeAd ? (
                    <View style={styles.nativeAdWrap}>
                        <NativeAdCard enabled={isFreeUser} />
                    </View>
                ) : null}
            </View>
        );
    };

    const renderEmptyState = () => (
        <View style={styles.postsWrapper}>
            {isInitialLoading ? (
                [0, 1, 2].map((item) => (
                    <PostCardSkeleton key={`post-card-skeleton-${item}`} />
                ))
            ) : (
                <View style={styles.emptyState}>
                    <Text style={styles.emptyStateText}>
                        {normalizedQuery
                            ? "No posts match your search."
                            : "No posts yet. Be the first to share!"}
                    </Text>
                </View>
            )}
        </View>
    );

    const renderFooter = () => {
        if (isFetchingNextPage) {
            return (
                <View style={styles.footerLoader}>
                    <ActivityIndicator size="small" color={colors.accent} />
                </View>
            );
        }

        if (!hasNextPage && visiblePosts.length > 0) {
            return (
                <View style={styles.footerLoader}>
                    <Text style={styles.endOfFeedText}>You're all caught up!</Text>
                </View>
            );
        }

        return null;
    };

    return (
        <SafeAreaView style={styles.container} edges={["left", "right"]}>
            <View style={styles.backgroundGlowGreen} />
            <View style={styles.backgroundGlowBlue} />
            <TopToast message={toastMsg} onHide={() => setToastMsg(null)} />
            <FlatList
                data={visiblePosts}
                keyExtractor={(post) => post.id}
                renderItem={renderPostItem}
                contentContainerStyle={styles.scrollContainer}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
                overScrollMode="never"
                contentInsetAdjustmentBehavior="automatic"
                ListHeaderComponent={renderListHeader}
                ListEmptyComponent={renderEmptyState}
                ListFooterComponent={renderFooter}
                onEndReached={handleEndReached}
                onEndReachedThreshold={0.6}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() => void handleRefresh()}
                        tintColor={colors.accent}
                        colors={[colors.accent]}
                    />
                }
            />
        </SafeAreaView>
    );
}
