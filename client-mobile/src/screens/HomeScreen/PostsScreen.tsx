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
    Alert,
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
    type PostFeed,
    type PostsResponse,
    type StreakStoriesResponse,
    type StreakStory,
} from "../../api/posts";
import { useAuthStore } from "../../store/authStore";
import { useSavedPostsStore } from "../../store/savedPostsStore";
import { colors } from "../../styling/theme";
import { useAdEligibility } from "../../hooks/useAdEligibility";
import { useDebounce } from "../../hooks/useDebounce";
import { queryKeys } from "../../hooks/queries/queryKeys";
import type { RootStackParamList } from "../../types/types";
import {
    blockUser,
    reportSafetyConcern,
    type SafetyReportReason,
} from "../../api/safety";
import { logAnalyticsEvent } from "../../services/analytics";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

type PostsInfiniteData = InfiniteData<PostsResponse, string | null>;
type StreakStoriesInfiniteData = InfiniteData<StreakStoriesResponse, string | null>;

const STORY_CARD_WIDTH = 82;

const getInitials = (username: string) => username.substring(0, 1).toUpperCase();

const uniqueById = <T extends { id: string }>(items: T[]): T[] => {
    const seen = new Set<string>();
    return items.filter((item) => {
        if (seen.has(item.id)) return false;
        seen.add(item.id);
        return true;
    });
};

const uniqueStoriesByUser = (stories: StreakStory[]): StreakStory[] => {
    const seen = new Set<string>();
    return stories.filter((story) => {
        if (seen.has(story.userId)) return false;
        seen.add(story.userId);
        return true;
    });
};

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
    const rotate = React.useRef(new Animated.Value(0)).current;
    const glow = React.useRef(new Animated.Value(0)).current;
    const burst = React.useRef(new Animated.Value(0)).current;
    const hasMounted = React.useRef(false);

    useEffect(() => {
        if (!hasMounted.current) {
            hasMounted.current = true;
            scale.setValue(isVoted ? 1.08 : 1);
            return;
        }

        scale.stopAnimation();
        rotate.stopAnimation();
        glow.stopAnimation();
        burst.stopAnimation();

        rotate.setValue(0);
        glow.setValue(0);
        burst.setValue(0);
        scale.setValue(isVoted ? 0.84 : 1.16);

        Animated.parallel([
            Animated.sequence([
                Animated.spring(scale, {
                    toValue: isVoted ? 1.26 : 0.92,
                    friction: 4,
                    tension: 150,
                    useNativeDriver: true,
                }),
                Animated.spring(scale, {
                    toValue: isVoted ? 1.08 : 1,
                    friction: 5,
                    tension: 115,
                    useNativeDriver: true,
                }),
            ]),
            Animated.sequence([
                Animated.timing(rotate, {
                    toValue: isVoted ? 1 : -1,
                    duration: 110,
                    easing: Easing.out(Easing.quad),
                    useNativeDriver: true,
                }),
                Animated.spring(rotate, {
                    toValue: 0,
                    friction: 5,
                    tension: 130,
                    useNativeDriver: true,
                }),
            ]),
            Animated.timing(glow, {
                toValue: 1,
                duration: isVoted ? 460 : 340,
                easing: Easing.out(Easing.cubic),
                useNativeDriver: true,
            }),
            Animated.timing(burst, {
                toValue: 1,
                duration: isVoted ? 520 : 360,
                easing: Easing.out(Easing.cubic),
                useNativeDriver: true,
            }),
        ]).start();
    }, [burst, glow, isVoted, rotate, scale]);

    const animatedRotation = rotate.interpolate({
        inputRange: [-1, 0, 1],
        outputRange: ["-13deg", "0deg", "13deg"],
    });
    const glowOpacity = glow.interpolate({
        inputRange: [0, 0.16, 1],
        outputRange: [0, isVoted ? 0.34 : 0.2, 0],
    });
    const glowScale = glow.interpolate({
        inputRange: [0, 1],
        outputRange: [0.72, isVoted ? 1.75 : 1.35],
    });
    const burstOpacity = burst.interpolate({
        inputRange: [0, 0.12, 0.78, 1],
        outputRange: [0, 1, 1, 0],
    });
    const burstScale = burst.interpolate({
        inputRange: [0, 0.2, 1],
        outputRange: [0.3, 1, 0.68],
    });
    const particleDirection = isVoted ? -1 : 1;
    const particleColor = isVoted ? colors.accent : colors.textMuted;

    return (
        <TouchableOpacity
            style={styles.voteButton}
            onPress={onPress}
            disabled={disabled}
            activeOpacity={0.78}
            hitSlop={{ top: 8, right: 8, bottom: 8, left: 8 }}
        >
            <Animated.View
                pointerEvents="none"
                style={[
                    styles.voteGlow,
                    {
                        backgroundColor: isVoted ? colors.accent : colors.textMuted,
                        opacity: glowOpacity,
                        transform: [{ scale: glowScale }],
                    },
                ]}
            />
            {[0, 1, 2].map((particle) => {
                const translateX = burst.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, particle === 0 ? -13 : particle === 1 ? 0 : 13],
                });
                const translateY = burst.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, particleDirection * (particle === 1 ? 18 : 13)],
                });

                return (
                    <Animated.View
                        key={particle}
                        pointerEvents="none"
                        style={[
                            styles.voteParticle,
                            {
                                backgroundColor: particleColor,
                                opacity: burstOpacity,
                                transform: [
                                    { translateX },
                                    { translateY },
                                    { scale: burstScale },
                                ],
                            },
                        ]}
                    />
                );
            })}
            <Animated.Text
                style={[
                    styles.voteInfinityMark,
                    {
                        color: isVoted ? colors.accent : colors.textSecondary,
                        transform: [{ scale }, { rotate: animatedRotation }],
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
    const pendingVoteIdsRef = React.useRef<Set<string>>(new Set());
    const [pendingVoteIds, setPendingVoteIds] = useState<Set<string>>(() => new Set());
    const [toastMsg, setToastMsg] = useState<string | null>(null);
    const [storySeed, setStorySeed] = useState(() => `${Date.now()}-${Math.random()}`);
    const [feedMode, setFeedMode] = useState<PostFeed>("all");
    const postsQueryKey = queryKeys.postsFeed(feedMode);
    const token = useAuthStore((state) => state.accessToken);
    const user = useAuthStore((state) => state.user);
    const hydrateSavedPosts = useSavedPostsStore((state) => state.hydrate);
    const { isFreeUser } = useAdEligibility();

    useEffect(() => {
        void hydrateSavedPosts(user?.id ?? null);
    }, [hydrateSavedPosts, user?.id]);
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
        ReturnType<typeof queryKeys.postsFeed>,
        string | null
    >({
        queryKey: postsQueryKey,
        enabled: Boolean(token),
        initialPageParam: null,
        queryFn: ({ pageParam }) => {
            if (!token) {
                throw new Error("Missing auth token");
            }

            return getPosts(token, pageParam, feedMode);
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
        () => uniqueById(postsData?.pages.flatMap((page) => page.posts) ?? []),
        [postsData]
    );
    const streakStories = useMemo(
        () => uniqueStoriesByUser(streakStoriesData?.pages.flatMap((page) => page.stories) ?? []),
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
            postType: "community",
            workoutSummary: null,
            userId: user?.id ?? "",
            username: user?.username ?? "You",
            authorRole: user?.role ?? null,
            authorProfile: {
                avatarUrl: null,
                bannerUrl: null,
                activeFrame: null,
            },
            votes: 0,
            commentsCount: 0,
            score: Number.MAX_SAFE_INTEGER,
            userVoted: false,
            createdAt: now,
            updatedAt: now,
        };

        await queryClient.cancelQueries({ queryKey: postsQueryKey });
        queryClient.setQueryData<PostsInfiniteData>(
            postsQueryKey,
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
                void logAnalyticsEvent("community_post_created", {
                    has_image: Boolean(image),
                    tag: title.trim(),
                });
                // Backend create endpoint does not return the created post entity.
                // Reconcile optimistic temp ids with server ids after success.
                void refetch();
            } else {
                queryClient.setQueryData<PostsInfiniteData>(
                    postsQueryKey,
                    (currentData) => removePostFromPages(currentData, optimisticPost.id)
                );
                setToastMsg(response.message || "Failed to create post");
            }
        } catch (error) {
            queryClient.setQueryData<PostsInfiniteData>(
                postsQueryKey,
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

    const submitPostReport = async (post: Post, reason: SafetyReportReason) => {
        if (!token) return;

        try {
            const response = await reportSafetyConcern(token, {
                targetType: "post",
                targetId: post.id,
                reason,
            });
            setToastMsg(response.message || "Report submitted for review.");
            void logAnalyticsEvent("safety_report_submitted", {
                target_type: "post",
                reason,
            });
        } catch (error) {
            setToastMsg(error instanceof Error ? error.message : "Could not submit report.");
        }
    };

    const confirmBlockAuthor = (post: Post) => {
        Alert.alert(
            `Block ${post.username}?`,
            "You will no longer see each other's posts, comments, profiles, or follows.",
            [
                { text: "Cancel", style: "cancel" },
                {
                    text: "Block",
                    style: "destructive",
                    onPress: () => {
                        void (async () => {
                            if (!token) return;
                            try {
                                await blockUser(token, post.userId);
                                queryClient.removeQueries({ queryKey: queryKeys.posts });
                                void queryClient.invalidateQueries({ queryKey: queryKeys.profile });
                                setToastMsg(`${post.username} has been blocked.`);
                                void logAnalyticsEvent("user_blocked", { source: "feed" });
                            } catch (error) {
                                setToastMsg(error instanceof Error ? error.message : "Could not block user.");
                            }
                        })();
                    },
                },
            ]
        );
    };

    const openPostSafetyActions = (post: Post) => {
        Alert.alert("Post options", `Choose an action for ${post.username}'s post.`, [
            {
                text: "Report post",
                onPress: () => Alert.alert(
                    "Why are you reporting this?",
                    "Your report is private and will be reviewed by the moderation team.",
                    [
                        { text: "Spam", onPress: () => void submitPostReport(post, "spam") },
                        { text: "Harassment", onPress: () => void submitPostReport(post, "harassment") },
                        { text: "Other", onPress: () => void submitPostReport(post, "other") },
                    ],
                    { cancelable: true }
                ),
            },
            { text: "Block user", style: "destructive", onPress: () => confirmBlockAuthor(post) },
            { text: "Cancel", style: "cancel" },
        ]);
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

    const setVotePending = useCallback((postId: string, isPending: boolean) => {
        const nextPendingVoteIds = new Set(pendingVoteIdsRef.current);

        if (isPending) {
            nextPendingVoteIds.add(postId);
        } else {
            nextPendingVoteIds.delete(postId);
        }

        pendingVoteIdsRef.current = nextPendingVoteIds;
        setPendingVoteIds(nextPendingVoteIds);
    }, []);

    const handleVote = (postToVote: Post) => {
        const postId = postToVote.id;

        if (!token) {
            setToastMsg("You must be logged in to vote");
            return;
        }

        if (postId.startsWith("temp-")) {
            setToastMsg("Post is still syncing. Try again in a moment.");
            return;
        }

        if (pendingVoteIdsRef.current.has(postId)) {
            return;
        }

        setVotePending(postId, true);

        void queryClient.cancelQueries({ queryKey: postsQueryKey });
        queryClient.setQueryData<PostsInfiniteData>(
            postsQueryKey,
            (currentData) => updatePostInPages(currentData, postId, (post) => ({
                ...post,
                userVoted: !post.userVoted,
                votes: Math.max(post.votes + (post.userVoted ? -1 : 1), 0),
            }))
        );

        void (async () => {
            try {
                const response = await votePost(token, postId);

                if (!response.success) {
                    queryClient.setQueryData<PostsInfiniteData>(
                        postsQueryKey,
                        (currentData) => updatePostInPages(currentData, postId, () => postToVote)
                    );
                    setToastMsg(response.message || "Failed to vote");
                    return;
                }

                void logAnalyticsEvent("post_vote_changed", {
                    voted: response.userVoted ?? !postToVote.userVoted,
                    feed: feedMode,
                });

                void queryClient.invalidateQueries({ queryKey: queryKeys.leaderboard });

                if (typeof response.userVoted === "boolean") {
                    const serverUserVoted = response.userVoted;

                    queryClient.setQueryData<PostsInfiniteData>(
                        postsQueryKey,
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
                queryClient.setQueryData<PostsInfiniteData>(
                    postsQueryKey,
                    (currentData) => updatePostInPages(currentData, postId, () => postToVote)
                );
                const message = error instanceof Error ? error.message : "Failed to vote";
                setToastMsg(message);
            } finally {
                setVotePending(postId, false);
            }
        })();
    };

    const isInitialLoading = isLoading && fetchedPosts.length === 0;
    const refreshing = isRefetching && !isFetchingNextPage;

    const listHeader = (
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
                        numberOfLines={1}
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
                                <Text style={styles.smallPostButtonText} numberOfLines={1} ellipsizeMode="tail">
                                    Post
                                </Text>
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

            <View
                style={styles.feedTabs}
                accessibilityRole="tablist"
                accessibilityLabel="Post feed sections"
            >
                <TouchableOpacity
                    style={[styles.feedTab, feedMode === "all" && styles.feedTabActive]}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: feedMode === "all" }}
                    onPress={() => setFeedMode("all")}
                >
                    <Ionicons
                        name="globe-outline"
                        size={16}
                        color={feedMode === "all" ? colors.onAccent : colors.textSecondary}
                    />
                    <Text style={[styles.feedTabText, feedMode === "all" && styles.feedTabTextActive]}>All</Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={[styles.feedTab, feedMode === "following" && styles.feedTabActive]}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: feedMode === "following" }}
                    onPress={() => setFeedMode("following")}
                >
                    <Ionicons
                        name="people-outline"
                        size={16}
                        color={feedMode === "following" ? colors.onAccent : colors.textSecondary}
                    />
                    <Text style={[styles.feedTabText, feedMode === "following" && styles.feedTabTextActive]}>Following</Text>
                </TouchableOpacity>
            </View>

            <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>
                    {feedMode === "following" ? "Following Posts" : "Hot Posts"}
                </Text>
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
                    onMore={item.userId !== user?.id ? () => openPostSafetyActions(item) : undefined}
                    onToggleSaved={(saved) =>
                        setToastMsg(saved ? "Saved to your collection" : "Removed from saved")
                    }
                    voteControl={
                        <VoteControl
                            isVoted={item.userVoted}
                            disabled={pendingVoteIds.has(item.id)}
                            onPress={() => handleVote(item)}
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
                            : feedMode === "following"
                                ? "Follow people to see their posts here."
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
                ListHeaderComponent={listHeader}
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
