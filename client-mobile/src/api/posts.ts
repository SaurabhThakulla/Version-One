import api from "./axios";

import type { ProfileCatalogItem, ProfilePost } from "./profile";
import type { UserRole } from "../types/user";
import { getLocalDateKey } from "../utils/date";

/**
 * Fixed set of post tags. A post no longer has a free-text title — the user
 * picks one of these tags, which is shown highlighted at the top of the post.
 * Keep this list in sync with POST_TAGS in server/src/utils/zod.ts.
 */
export const POST_TAGS = [
    "Workout",
    "Nutrition",
    "Progress",
    "Question",
    "Motivation",
    "Recipe",
    "Milestone",
    "Advice",
    "Recovery",
    "General",
] as const;

export type PostTag = (typeof POST_TAGS)[number];

export type AuthorProfileCustomization = {
    avatarUrl: string | null;
    bannerUrl: string | null;
    activeFrame: ProfileCatalogItem | null;
};

export type Post = {
    id: string;
    title: string;
    description: string;
    imageUrl: string | null;
    postType: "community" | "workout";
    workoutSummary: WorkoutPostSummary | null;
    userId: string;
    username: string;
    authorRole: UserRole | null;
    authorProfile: AuthorProfileCustomization;
    votes: number;
    commentsCount: number;
    score: number;
    userVoted: boolean;
    createdAt: string;
    updatedAt: string;
};

export type PostComment = {
    id: string;
    postId: string;
    userId: string;
    content: string;
    createdAt: string;
    username: string;
    authorRole: UserRole;
    authorProfile: {
        avatarUrl: string | null;
        activeFrame: ProfileCatalogItem | null;
    };
    canDelete: boolean;
};

export type PostCommentsResponse = {
    success: boolean;
    message: string;
    comments: PostComment[];
    commentsCount: number;
    nextCursor: string | null;
    hasNextPage: boolean;
};

export type PostCommentMutationResponse = {
    success: boolean;
    message: string;
    comment?: PostComment;
    commentsCount: number;
};

export type PostPayload = {
    title: string;
    description: string;
    /** Base64-encoded image (no data: prefix), uploaded to Cloudinary server-side. */
    image?: string;
    mimeType?: string;
};

export type PostsResponse = {
    success: boolean;
    message: string;
    posts: Post[];
    nextCursor: string | null;
    hasNextPage: boolean;
};

export type WorkoutPostSummary = {
    workoutTitle: string;
    durationMinutes: number;
    caloriesBurned: number;
    totalSets: number;
    totalVolume: number;
    totalDistanceKm: number;
    completedExerciseCount: number;
};

export type SharedWorkoutSet = {
    id: string;
    setNumber: number;
    reps: number;
    weight: number;
    distanceKm: number;
    durationMinutes: number;
    completed: boolean;
};

export type SharedWorkoutExercise = {
    id: string;
    exerciseCatalogId: string | null;
    trackingType: "strength" | "cardio";
    title: string;
    targetMuscle: string;
    orderIndex: number;
    sets: SharedWorkoutSet[];
};

export type SharedWorkoutSnapshot = {
    workoutTitle: string;
    category: string;
    durationMinutes: number;
    caloriesBurned: number;
    totalSets: number;
    totalReps: number;
    totalVolume: number;
    totalDistanceKm: number;
    totalCardioMinutes: number;
    completedExerciseCount: number;
    finishedAt: string;
    activityDate: string | null;
    exercises: SharedWorkoutExercise[];
    muscleGroups: Array<{ name: string; sets: number; volume: number }>;
};

export type PostFeed = "all" | "following";

export type StreakStory = {
    userId: string;
    username: string;
    role: UserRole | null;
    currentStreak: number;
    avatarUrl: string | null;
    activeFrame: ProfileCatalogItem | null;
};

export type StreakStoriesResponse = {
    success: boolean;
    message: string;
    stories: StreakStory[];
    nextCursor: string | null;
    hasNextPage: boolean;
};

export type PostResponse = {
    success: boolean;
    message: string;
    userVoted?: boolean;
    description?: string;
};

export type WorkoutPostShareResponse = {
    success: boolean;
    message: string;
    postId: string | null;
    alreadyShared: boolean;
};

export type WorkoutPostDetailsResponse = {
    success: boolean;
    message: string;
    workout: SharedWorkoutSnapshot;
};

export type UserPostsResponse = {
    success: boolean;
    message: string;
    posts: ProfilePost[];
};

// GET /posts/get-posts
export const getPosts = async (
    token: string,
    cursor?: string | null,
    feed: PostFeed = "all"
): Promise<PostsResponse> => {
    const params = new URLSearchParams();
    params.append("limit", "20");
    params.append("feed", feed);
    if (cursor) params.append("cursor", cursor);

    const response = await api.get(`/posts/get-posts?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
};

export const getStreakStories = async (
    token: string,
    cursor: string | null,
    seed: string
): Promise<StreakStoriesResponse> => {
    const params = new URLSearchParams();
    params.append("limit", "5");
    params.append("seed", seed);
    params.append("date", getLocalDateKey());
    if (cursor) params.append("cursor", cursor);

    const response = await api.get(`/posts/streak-stories?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
};

export const getMyVotedPosts = async (
    token: string
): Promise<UserPostsResponse> => {
    const response = await api.get("/posts/my-votes", {
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
};

export const getMyPosts = async (
    token: string
): Promise<UserPostsResponse> => {
    const response = await api.get("/posts/my-posts", {
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
};

// POST /posts/add-post
export const addPost = async (token: string, data: PostPayload): Promise<PostResponse> => {
    const response = await api.post("/posts/add-post", data, {
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
};

export const shareWorkoutToFeed = async (
    token: string,
    data: {
        sessionId: string;
        caption?: string;
        image?: string;
        mimeType?: string;
    }
): Promise<WorkoutPostShareResponse> => {
    const response = await api.post("/posts/share-workout", data, {
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
};

export const getWorkoutPostDetails = async (
    token: string,
    postId: string
): Promise<WorkoutPostDetailsResponse> => {
    const response = await api.get(`/posts/${postId}/workout-details`, {
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
};

export const updateWorkoutPostCaption = async (
    token: string,
    postId: string,
    caption: string
): Promise<PostResponse> => {
    const response = await api.patch(
        `/posts/workout/${postId}/caption`,
        { caption },
        { headers: { Authorization: `Bearer ${token}` } }
    );
    return response.data;
};

// PUT /posts/edit-post/:id
export const editPost = async (token: string, id: string, data: PostPayload): Promise<PostResponse> => {
    const response = await api.put(`/posts/edit-post/${id}`, data, {
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
};

// DELETE /posts/delete-post/:id
export const deletePost = async (token: string, id: string): Promise<PostResponse> => {
    const response = await api.delete(`/posts/delete-post/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
};

export const votePost = async (token: string, id: string): Promise<PostResponse> => {
    const response = await api.put(`/posts/vote/${id}`, {}, {
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
};

export const getPostComments = async (
    token: string,
    postId: string,
    cursor?: string | null
): Promise<PostCommentsResponse> => {
    const params = new URLSearchParams({ limit: "20" });
    if (cursor) params.append("cursor", cursor);

    const response = await api.get(
        `/posts/${postId}/comments?${params.toString()}`,
        { headers: { Authorization: `Bearer ${token}` } }
    );
    return response.data;
};

export const addPostComment = async (
    token: string,
    postId: string,
    content: string
): Promise<PostCommentMutationResponse> => {
    const response = await api.post(
        `/posts/${postId}/comments`,
        { content },
        { headers: { Authorization: `Bearer ${token}` } }
    );
    return response.data;
};

export const deletePostComment = async (
    token: string,
    postId: string,
    commentId: string
): Promise<PostCommentMutationResponse> => {
    const response = await api.delete(
        `/posts/${postId}/comments/${commentId}`,
        { headers: { Authorization: `Bearer ${token}` } }
    );
    return response.data;
};

export const editPostComment = async (
    token: string,
    postId: string,
    commentId: string,
    content: string
): Promise<PostCommentMutationResponse> => {
    const response = await api.patch(
        `/posts/${postId}/comments/${commentId}`,
        { content },
        { headers: { Authorization: `Bearer ${token}` } }
    );
    return response.data;
};
