import React, { useEffect, useState } from "react";
import axios from "axios";
import { useQuery } from "@tanstack/react-query";
import {
    ActivityIndicator,
    Image,
    Modal,
    ScrollView,
    Switch,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useNavigation } from "@react-navigation/native";
import { SafeAreaView } from "react-native-safe-area-context";

import { getMyPosts, getMyVotedPosts, POST_TAGS, type Post } from "../../api/posts";
import type { Profile, ProfileImagePayload } from "../../api/profile";
import ImageUploadButton from "../../components/profile/ImageUploadButton";
import PostCardWithAuthorBanner from "../../components/profile/PostCardWithAuthorBanner";
import SavablePostCard from "../../components/profile/SavablePostCard";
import ProfilePostsList, {
    ProfilePostListItem,
} from "../../components/profile/ProfilePostsList";
import TagSelector from "../../components/ui/TagSelector";
import TopToast from "../../components/TopToast";
import {
    useDeleteAccountMutation,
    useDeleteProfilePostMutation,
    useEditProfilePostMutation,
    useEditWorkoutCaptionMutation,
    useEquipProfileBannerMutation,
    useEquipProfileFrameMutation,
    useRemoveProfileAvatarMutation,
    useUpdatePrivacyMutation,
    useUpdateProfileMutation,
    useUploadProfileAvatarMutation,
    useUploadProfileBannerMutation,
} from "../../hooks/mutations/useProfileMutation";
import { useProfileQuery } from "../../hooks/queries/useProfileQuery";
import { useProfileFramesQuery, useShopQuery } from "../../hooks/queries/useShopQuery";
import { queryKeys } from "../../hooks/queries/queryKeys";
import { queryClient } from "../../lib/queryClient";
import { useAuthStore } from "../../store/authStore";
import { EMPTY_SAVED_POSTS, useSavedPostsStore } from "../../store/savedPostsStore";
import { useThemeStore } from "../../store/themeStore";
import { styles } from "../../styling/Page/profileStyles";
import { colors } from "../../styling/theme";
import type { RootStackParamList } from "../../types/types";
import AvatarWithFrame from "../../components/profile/AvatarWithFrame";
import {
    createNotificationChannel,
    getAuraReminderStatus,
    requestNotificationPermission,
    sendAuraReminderTestNotification,
    startAuraReminderNotification,
    stopAuraReminderNotification,
} from "../../services/notifications/auraReminderNotification";
import {
    disableAuraPushNotifications,
    enableAuraPushNotifications,
    getAuraPushOptIn,
} from "../../services/notifications/auraPushNotifications";
import { logAnalyticsEvent } from "../../services/analytics";
import { LEGAL_LINKS, openLegalLink } from "../../config/legalLinks";
import { getBlockedUsers, unblockUser } from "../../api/safety";

import SubscriptionSettingsSection from '../../components/SubscriptionSettingsSection';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;
type SettingsView = "settings" | "activity";
type ActivityPanel = "menu" | "posts" | "votes" | "saved";

function getPostTimeLabel(createdAt: string) {
    const hoursAgo = Math.floor((Date.now() - new Date(createdAt).getTime()) / 36e5);
    return hoursAgo < 1 ? "just now" : `${hoursAgo}h ago`;
}

function getPostEditedState(createdAt: string, updatedAt: string) {
    return new Date(updatedAt).getTime() - new Date(createdAt).getTime() > 1000;
}

function getInitials(username: string) {
    return username.substring(0, 1).toUpperCase();
}

export default function SettingsScreen() {
    const navigation = useNavigation<NavigationProp>();
    const token = useAuthStore((state) => state.accessToken);
    const clearToken = useAuthStore((state) => state.clearToken);
    const savedPostsUserId = useAuthStore((state) => state.user?.id ?? null);
    const hydrateSavedPosts = useSavedPostsStore((state) => state.hydrate);
    const savedPosts = useSavedPostsStore((state) =>
        savedPostsUserId
            ? state.savedByUser[savedPostsUserId] ?? EMPTY_SAVED_POSTS
            : EMPTY_SAVED_POSTS
    );
    const colorScheme = useThemeStore((state) => state.scheme);
    const setColorScheme = useThemeStore((state) => state.setScheme);
    const profileQuery = useProfileQuery();
    const profile = profileQuery.data?.profile ?? null;
    const deleteAccountMutation = useDeleteAccountMutation();
    const editPostMutation = useEditProfilePostMutation();
    const editWorkoutCaptionMutation = useEditWorkoutCaptionMutation();
    const deletePostMutation = useDeleteProfilePostMutation();
    const updateProfileMutation = useUpdateProfileMutation();
    const uploadAvatarMutation = useUploadProfileAvatarMutation();
    const removeAvatarMutation = useRemoveProfileAvatarMutation();
    const uploadBannerMutation = useUploadProfileBannerMutation();
    const equipBannerMutation = useEquipProfileBannerMutation();
    const equipFrameMutation = useEquipProfileFrameMutation();
    const updatePrivacyMutation = useUpdatePrivacyMutation();
    const [view, setView] = useState<SettingsView>("settings");
    const [activityPanel, setActivityPanel] = useState<ActivityPanel>("menu");
    const [settingsSearchQuery, setSettingsSearchQuery] = useState("");
    const [toastMsg, setToastMsg] = useState<string | null>(null);
    const [isEditProfileVisible, setIsEditProfileVisible] = useState(false);
    const [isRemoveAvatarConfirmationVisible, setIsRemoveAvatarConfirmationVisible] = useState(false);
    const [isDeleteAccountVisible, setIsDeleteAccountVisible] = useState(false);
    const [isLogoutConfirmationVisible, setIsLogoutConfirmationVisible] = useState(false);
    const [isBlockedUsersVisible, setIsBlockedUsersVisible] = useState(false);
    const [unblockingUserId, setUnblockingUserId] = useState<string | null>(null);
    const [profileNameDraft, setProfileNameDraft] = useState("");
    const [profileEmailDraft, setProfileEmailDraft] = useState("");
    const [profileBannerDraftId, setProfileBannerDraftId] = useState<string | null | undefined>(undefined);
    const [profileFrameDraftId, setProfileFrameDraftId] = useState<string | null | undefined>(undefined);
    const [isAuraReminderEnabled, setIsAuraReminderEnabled] = useState(false);
    const [isAuraReminderLoading, setIsAuraReminderLoading] = useState(true);
    const [isAuraReminderUpdating, setIsAuraReminderUpdating] = useState(false);
    const [isPushUpdatesEnabled, setIsPushUpdatesEnabled] = useState(false);
    const [isPushUpdatesUpdating, setIsPushUpdatesUpdating] = useState(false);
    const [isPrivateAccount, setIsPrivateAccount] = useState(false);
    const [editingPost, setEditingPost] = useState<Profile["posts"][number] | null>(null);
    const [editTitle, setEditTitle] = useState("");
    const [editDescription, setEditDescription] = useState("");
    const [deletingPostId, setDeletingPostId] = useState<string | null>(null);
    const [postPendingDelete, setPostPendingDelete] = useState<Profile["posts"][number] | null>(null);
    const [votedPostItems, setVotedPostItems] = useState<ProfilePostListItem[]>([]);
    const [isVotedPostsLoading, setIsVotedPostsLoading] = useState(false);
    const [votedPostsError, setVotedPostsError] = useState<string | null>(null);
    const profileFramesQuery = useProfileFramesQuery(isEditProfileVisible);
    const shopQuery = useShopQuery(isEditProfileVisible);
    const savingPost = editPostMutation.isPending || editWorkoutCaptionMutation.isPending;
    const myPostsQuery = useQuery({
        queryKey: [...queryKeys.posts, "my-posts"] as const,
        enabled: Boolean(token && view === "activity" && activityPanel === "posts"),
        queryFn: function () {
            if (!token) {
                throw new Error("Missing auth token");
            }

            return getMyPosts(token);
        },
    });
    const blockedUsersQuery = useQuery({
        queryKey: ["safety", "blocked-users"] as const,
        enabled: Boolean(token && isBlockedUsersVisible),
        queryFn: () => getBlockedUsers(token!),
        refetchOnMount: "always",
    });

    useEffect(() => {
        if (typeof profile?.isPrivate === "boolean") {
            setIsPrivateAccount(profile.isPrivate);
        }
    }, [profile?.isPrivate]);

    useEffect(() => {
        void hydrateSavedPosts(savedPostsUserId);
    }, [hydrateSavedPosts, savedPostsUserId]);

    useEffect(() => {
        let isMounted = true;

        const loadAuraReminderStatus = async () => {
            setIsAuraReminderLoading(true);
            const [isEnabled, pushOptIn] = await Promise.all([
                getAuraReminderStatus(),
                getAuraPushOptIn(),
            ]);

            if (isMounted) {
                setIsAuraReminderEnabled(isEnabled);
                setIsPushUpdatesEnabled(pushOptIn);
                setIsAuraReminderLoading(false);
            }
        };

        void loadAuraReminderStatus();

        return () => {
            isMounted = false;
        };
    }, []);

    const getMutationMessage = (error: unknown, fallback: string) => {
        if (axios.isAxiosError<{ message?: string }>(error)) {
            return error.response?.data?.message ?? fallback;
        }

        return error instanceof Error ? error.message : fallback;
    };

    const handleEditProfile = () => {
        setProfileNameDraft(profile?.username ?? "");
        setProfileEmailDraft(profile?.email ?? "");
        setProfileBannerDraftId(undefined);
        setProfileFrameDraftId(undefined);
        setIsEditProfileVisible(true);
    };

    const closeEditProfile = () => {
        if (
            updateProfileMutation.isPending ||
            uploadAvatarMutation.isPending ||
            removeAvatarMutation.isPending ||
            uploadBannerMutation.isPending ||
            equipBannerMutation.isPending ||
            equipFrameMutation.isPending
        ) {
            return;
        }

        setIsRemoveAvatarConfirmationVisible(false);
        setIsEditProfileVisible(false);
    };

    const handleSaveProfile = async () => {
        if (!profile) return;

        const username = profileNameDraft.trim();

        if (username.length < 3) {
            setToastMsg("Enter a valid name (at least 3 characters).");
            return;
        }

        const shouldEquipBanner =
            profileBannerDraftId !== undefined &&
            (profileBannerDraftId === null
                ? Boolean(profile.bannerUrl)
                : profileBannerDraftId !== activeOwnedBanner?.id);
        const shouldEquipFrame =
            profileFrameDraftId !== undefined &&
            (profileFrameDraftId === null
                ? Boolean(profile.activeFrame)
                : profileFrameDraftId !== profile.activeFrame?.id);

        try {
            const response = await updateProfileMutation.mutateAsync({
                username,
                // Email is locked — send the existing value; the server ignores it.
                email: profile.email,
            });

            await Promise.all([
                shouldEquipBanner ? equipBannerMutation.mutateAsync(profileBannerDraftId) : Promise.resolve(null),
                shouldEquipFrame ? equipFrameMutation.mutateAsync(profileFrameDraftId) : Promise.resolve(null),
            ]);

            setProfileBannerDraftId(undefined);
            setProfileFrameDraftId(undefined);
            setToastMsg(response.message || "Profile updated");
            setIsEditProfileVisible(false);
        } catch (error) {
            setToastMsg(getMutationMessage(error, "Could not update profile."));
        }
    };

    const handleAvatarPicked = async (payload: ProfileImagePayload) => {
        try {
            const response = await uploadAvatarMutation.mutateAsync(payload);
            setToastMsg(response.message || "Profile avatar updated");
        } catch (error) {
            setToastMsg(getMutationMessage(error, "Could not upload avatar."));
        }
    };

    const handleRemoveAvatar = async () => {
        try {
            const response = await removeAvatarMutation.mutateAsync();
            setToastMsg(response.message || "Profile avatar removed");
        } catch (error) {
            setToastMsg(getMutationMessage(error, "Could not remove profile avatar."));
        } finally {
            setIsRemoveAvatarConfirmationVisible(false);
        }
    };

    const confirmRemoveAvatar = () => {
        if (!profile?.avatarUrl || removeAvatarMutation.isPending) {
            return;
        }

        setIsRemoveAvatarConfirmationVisible(true);
    };

    const handleBannerPicked = async (payload: ProfileImagePayload) => {
        try {
            const response = await uploadBannerMutation.mutateAsync(payload);
            setToastMsg(response.message || "Profile banner updated");
        } catch (error) {
            setToastMsg(getMutationMessage(error, "Could not upload banner."));
        }
    };

    const handleSelectBanner = (bannerId: string | null) => {
        setProfileBannerDraftId(bannerId);
    };

    const handleSelectFrame = (frameId: string | null) => {
        setProfileFrameDraftId(frameId);
    };

    const handleThemeToggle = (useDarkTheme: boolean) => {
        void setColorScheme(useDarkTheme ? "dark" : "light");
    };

    const handleAuraReminderToggle = async (shouldEnable: boolean) => {
        if (isAuraReminderUpdating) return;

        setIsAuraReminderUpdating(true);

        try {
            if (shouldEnable) {
                const hasPermission = await requestNotificationPermission();

                if (!hasPermission) {
                    setIsAuraReminderEnabled(false);
                    setToastMsg("Allow notifications to enable Aurax Fit reminders.");
                    return;
                }

                await createNotificationChannel();
                await startAuraReminderNotification();
                setIsAuraReminderEnabled(true);
                setToastMsg("Aurax Fit reminders enabled.");
                void logAnalyticsEvent("notification_preference_changed", {
                    notification_type: "daily_coaching",
                    enabled: true,
                });
                return;
            }

            await stopAuraReminderNotification();
            setIsAuraReminderEnabled(false);
            setToastMsg("Aurax Fit reminders disabled.");
            void logAnalyticsEvent("notification_preference_changed", {
                notification_type: "daily_coaching",
                enabled: false,
            });
        } catch {
            const currentStatus = await getAuraReminderStatus();
            setIsAuraReminderEnabled(currentStatus);
            setToastMsg("Could not update Aurax Fit reminders. Please try again.");
        } finally {
            setIsAuraReminderUpdating(false);
        }
    };

    const handlePushUpdatesToggle = async (shouldEnable: boolean) => {
        if (isPushUpdatesUpdating) return;
        setIsPushUpdatesUpdating(true);

        try {
            if (shouldEnable) {
                const enabled = await enableAuraPushNotifications();
                setIsPushUpdatesEnabled(enabled);
                setToastMsg(
                    enabled
                        ? "Community and product updates enabled."
                        : "Allow notifications in device settings to enable updates."
                );
                if (!enabled) return;
            } else {
                await disableAuraPushNotifications();
                setIsPushUpdatesEnabled(false);
                setToastMsg("Community and product updates disabled.");
            }

            void logAnalyticsEvent("notification_preference_changed", {
                notification_type: "community_updates",
                enabled: shouldEnable,
            });
        } catch {
            setIsPushUpdatesEnabled(await getAuraPushOptIn());
            setToastMsg("Could not update notification preference. Please try again.");
        } finally {
            setIsPushUpdatesUpdating(false);
        }
    };

    const handleAuraReminderTest = async () => {
        if (isAuraReminderUpdating) return;

        setIsAuraReminderUpdating(true);

        try {
            await sendAuraReminderTestNotification();
            setToastMsg("Test notification sent. Check your notification tray.");
        } catch {
            setToastMsg("Test failed. Check notification permission in settings.");
        } finally {
            setIsAuraReminderUpdating(false);
        }
    };

    const handlePrivacyToggle = async (shouldBePrivate: boolean) => {
        if (updatePrivacyMutation.isPending) return;

        setIsPrivateAccount(shouldBePrivate);

        try {
            const response = await updatePrivacyMutation.mutateAsync(shouldBePrivate);
            setIsPrivateAccount(response.isPrivate);
            setToastMsg(response.message);
        } catch {
            setIsPrivateAccount(!shouldBePrivate);
            setToastMsg("Could not update privacy. Please try again.");
        }
    };

    const handleUnblockUser = async (userId: string) => {
        if (!token || unblockingUserId) return;
        setUnblockingUserId(userId);
        try {
            const response = await unblockUser(token, userId);
            setToastMsg(response.message || "User unblocked.");
            await blockedUsersQuery.refetch();
            void queryClient.invalidateQueries({ queryKey: queryKeys.posts });
        } catch (error) {
            setToastMsg(getMutationMessage(error, "Could not unblock user."));
        } finally {
            setUnblockingUserId(null);
        }
    };

    const handleConfirmLogout = async () => {
        // Clear the token first so the auth-gated navigator drops SettingsScreen
        // and returns to the landing screen; then wipe cached data.
        await clearToken();
        queryClient.clear();
    };

    const handleConfirmDeleteAccount = async () => {
        if (deleteAccountMutation.isPending) return;

        try {
            const response = await deleteAccountMutation.mutateAsync();
            setIsDeleteAccountVisible(false);
            setToastMsg(response.message || "Account deleted");
            queryClient.clear();
            await clearToken();
        } catch (error) {
            setToastMsg(getMutationMessage(error, "Could not delete account."));
        }
    };

    const openEditPost = (post: Profile["posts"][number]) => {
        setEditingPost(post);
        setEditTitle(post.title);
        setEditDescription(post.description);
    };

    const closeEditPost = () => {
        if (savingPost) return;

        setEditingPost(null);
        setEditTitle("");
        setEditDescription("");
    };

    const handleSavePost = async () => {
        if (!token || !editingPost) return;

        const nextTitle = editTitle.trim();
        const nextDescription = editDescription.trim();

        if (editingPost.postType === "workout") {
            try {
                const response = await editWorkoutCaptionMutation.mutateAsync({
                    postId: editingPost.id,
                    caption: editDescription,
                });
                if (!response.success) {
                    setToastMsg(response.message || "Failed to edit workout caption");
                    return;
                }
                setToastMsg("Workout caption updated");
                setEditingPost(null);
                setEditTitle("");
                setEditDescription("");
            } catch (error) {
                setToastMsg(error instanceof Error ? error.message : "Failed to edit workout caption");
            }
            return;
        }

        if (!nextTitle || !nextDescription) {
            setToastMsg("Post title and description are required");
            return;
        }

        try {
            const response = await editPostMutation.mutateAsync({
                postId: editingPost.id,
                data: {
                    title: nextTitle,
                    description: nextDescription,
                },
            });

            if (!response.success) {
                setToastMsg(response.message || "Failed to edit post");
                return;
            }

            setToastMsg("Post updated");
            setEditingPost(null);
            setEditTitle("");
            setEditDescription("");
        } catch (error) {
            setToastMsg(error instanceof Error ? error.message : "Failed to edit post");
        }
    };

    const openDeletePost = (post: Profile["posts"][number]) => {
        setPostPendingDelete(post);
    };

    const closeDeletePost = () => {
        if (deletingPostId) return;

        setPostPendingDelete(null);
    };

    const handleDeletePost = async () => {
        if (!postPendingDelete) return;

        const postId = postPendingDelete.id;
        if (!token || deletingPostId) return;

        try {
            setDeletingPostId(postId);
            const response = await deletePostMutation.mutateAsync(postId);

            if (!response.success) {
                setToastMsg(response.message || "Failed to delete post");
                return;
            }

            setPostPendingDelete(null);
            setToastMsg("Post deleted");
        } catch (error) {
            setToastMsg(error instanceof Error ? error.message : "Failed to delete post");
        } finally {
            setDeletingPostId(null);
        }
    };

    const handleShowMyVotes = async () => {
        setActivityPanel("votes");
        setVotedPostsError(null);

        if (!token) {
            setVotedPostsError("You must be logged in to view votes.");
            return;
        }

        try {
            setIsVotedPostsLoading(true);
            const response = await getMyVotedPosts(token);

            if (!response.success) {
                setVotedPostsError(response.message || "Could not load voted posts.");
                return;
            }

            setVotedPostItems(
                response.posts.map((post) => ({
                    id: post.id,
                    title: post.title,
                    description: post.description,
                    votes: post.votes,
                    commentsCount: post.commentsCount,
                    showMeta: true,
                    isEdited: getPostEditedState(post.createdAt, post.updatedAt),
                    timeLabel: getPostTimeLabel(post.createdAt),
                    descriptionNumberOfLines: 3,
                }))
            );
        } catch (error) {
            setVotedPostsError(getMutationMessage(error, "Could not load voted posts."));
        } finally {
            setIsVotedPostsLoading(false);
        }
    };

    const myPostRecords = myPostsQuery.data?.posts ?? profile?.posts ?? [];
    const getOwnedPostById = (postId: string) =>
        myPostRecords.find((post) => post.id === postId) ??
        profile?.posts.find((post) => post.id === postId) ??
        null;
    const myFeedPosts: Post[] = myPostRecords.map((post) => ({
        id: post.id,
        title: post.title,
        description: post.description,
        imageUrl: post.imageUrl,
        postType: post.postType,
        workoutSummary: post.workoutSummary,
        userId: profile?.id ?? "",
        username: profile?.username ?? "You",
        authorRole: profile?.role ?? null,
        authorProfile: {
            avatarUrl: profile?.avatarUrl ?? null,
            bannerUrl: profile?.bannerUrl ?? null,
            activeFrame: profile?.activeFrame ?? null,
        },
        votes: post.votes,
        commentsCount: post.commentsCount,
        score: 0,
        userVoted: false,
        createdAt: post.createdAt,
        updatedAt: post.updatedAt,
    }));
    const myPostsCountLabel = `${myPostRecords.length} ${myPostRecords.length === 1 ? "post" : "posts"}`;
    const ownedFrames = (profileFramesQuery.data?.frames ?? []).filter((frame) => frame.owned);
    const ownedBanners = (shopQuery.data?.shop.banners ?? []).filter((banner) => banner.owned);
    const activeOwnedBanner = ownedBanners.find(
        (banner) => Boolean(banner.imageUrl) && banner.imageUrl === profile?.bannerUrl
    );
    const selectedDraftBanner = profileBannerDraftId
        ? ownedBanners.find((banner) => banner.id === profileBannerDraftId)
        : null;
    const profilePreviewBannerUrl =
        profileBannerDraftId === undefined
            ? profile?.bannerUrl ?? null
            : selectedDraftBanner?.imageUrl ?? null;
    const activeBannerLabel =
        profileBannerDraftId === null
            ? "No banner"
            : selectedDraftBanner?.title ?? activeOwnedBanner?.title ?? (profile?.bannerUrl ? "Custom banner" : "No banner");
    const selectedDraftFrame = profileFrameDraftId
        ? ownedFrames.find((frame) => frame.id === profileFrameDraftId) ?? null
        : null;
    const profilePreviewFrame =
        profileFrameDraftId === undefined
            ? profile?.activeFrame ?? null
            : selectedDraftFrame;
    const activeFrameLabel = profilePreviewFrame?.name ?? "None";
    const isNoBannerSelected = profilePreviewBannerUrl === null;
    const isNoFrameSelected = profilePreviewFrame === null;
    const profilePreviewName = profileNameDraft.trim() || profile?.username || "You";
    const profilePreviewEmail = profileEmailDraft.trim() || profile?.email || "";
    const profilePreviewInitials = getInitials(profilePreviewName);
    const isProfileSavePending =
        updateProfileMutation.isPending ||
        equipBannerMutation.isPending ||
        equipFrameMutation.isPending;
    const isProfileStyleUpdating =
        uploadAvatarMutation.isPending ||
        removeAvatarMutation.isPending ||
        uploadBannerMutation.isPending ||
        isProfileSavePending;
    const normalizedSettingsSearch = settingsSearchQuery.trim().toLowerCase();
    const matchesSettingsSearch = (...values: string[]) =>
        normalizedSettingsSearch.length === 0 ||
        values.some((value) => value.toLowerCase().includes(normalizedSettingsSearch));
    const showMyActivitySetting = matchesSettingsSearch(
        "how you use the app",
        "my activity",
        "posts",
        "votes"
    );
    const showEditProfileSetting = matchesSettingsSearch(
        "your account",
        "edit profile",
        "personal details"
    );
    const showSubscriptionSetting = matchesSettingsSearch(
        'subscription',
        'membership',
        'starter pack',
        'aurax fit starter',
        'aurax fit pro',
        'premium',
        'upgrade',
        'restore purchases',
        'manage plan'
    );
    const showDarkModeSetting = matchesSettingsSearch(
        "your app and media",
        "dark mode",
        "dark theme",
        "appearance"
    );
    const showAuraReminderSetting = matchesSettingsSearch(
        "notifications",
        "aura reminder",
        "progress reminders",
        "community updates",
        "product updates"
    );
    const showPrivateAccountSetting = matchesSettingsSearch(
        "who can see your content",
        "private account",
        "privacy",
        "blocked accounts",
        "unblock"
    );
    const showLogoutSetting = matchesSettingsSearch("login", "log out", "logout", "sign out");
    const showDeleteAccountSetting = matchesSettingsSearch(
        "account ownership and control",
        "delete account",
        "remove account"
    );
    const hasSettingsSearchResults = [
        showMyActivitySetting,
        showEditProfileSetting,
        showSubscriptionSetting,
        showDarkModeSetting,
        showAuraReminderSetting,
        showPrivateAccountSetting,
        showLogoutSetting,
        showDeleteAccountSetting,
    ].some(Boolean);

    const settingsTitle = (() => {
        if (view === "settings") return "Settings and activity";
        if (activityPanel === "posts") return "My posts";
        if (activityPanel === "votes") return "My votes";
        if (activityPanel === "saved") return "Saved posts";
        return "My activity";
    })();

    const handleHeaderBack = () => {
        if (view === "activity") {
            if (activityPanel !== "menu") {
                setActivityPanel("menu");
                return;
            }

            setView("settings");
            return;
        }

        navigation.goBack();
    };

    const renderHeader = () => (
        <View style={styles.settingsSheetHeader}>
            <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Back"
                style={styles.settingsHeaderBackButton}
                onPress={handleHeaderBack}
            >
                <Ionicons name="chevron-back" size={26} color={colors.text} />
            </TouchableOpacity>
            <Text style={styles.settingsSheetTitle}>{settingsTitle}</Text>
        </View>
    );

    return (
        <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
            <TopToast
                title={isLogoutConfirmationVisible ? "Log out" : undefined}
                message={isLogoutConfirmationVisible
                    ? "Are you sure you want to log out of your account?"
                    : toastMsg}
                onHide={() => {
                    setIsLogoutConfirmationVisible(false);
                    setToastMsg(null);
                }}
                actions={isLogoutConfirmationVisible
                    ? [
                        {
                            label: "Cancel",
                            variant: "secondary",
                            onPress: () => undefined,
                        },
                        {
                            label: "Log out",
                            variant: "danger",
                            onPress: () => {
                                void handleConfirmLogout();
                            },
                        },
                    ]
                    : undefined}
            />

            <View style={styles.settingsSheet}>
                {renderHeader()}
                {view === "settings" ? (
                    <View style={styles.settingsSearchBar}>
                        <Ionicons name="search-outline" size={18} color={colors.textMuted} />
                        <TextInput
                            value={settingsSearchQuery}
                            onChangeText={setSettingsSearchQuery}
                            placeholder="Search"
                            placeholderTextColor={colors.textMuted}
                            autoCapitalize="none"
                            autoCorrect={false}
                            style={styles.settingsSearchInput}
                        />
                        {settingsSearchQuery.length > 0 ? (
                            <TouchableOpacity
                                accessibilityRole="button"
                                accessibilityLabel="Clear settings search"
                                hitSlop={8}
                                onPress={() => setSettingsSearchQuery("")}
                            >
                                <Ionicons name="close-circle" size={18} color={colors.textMuted} />
                            </TouchableOpacity>
                        ) : null}
                    </View>
                ) : null}

                <ScrollView
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={styles.settingsContent}
                >
                    {view === "settings" ? (
                        <>
                            {showMyActivitySetting ? (
                                <>
                                    <Text style={styles.settingsSectionTitle}>How you use the app</Text>
                                    <TouchableOpacity
                                        activeOpacity={0.84}
                                        style={styles.settingsAction}
                                        onPress={() => {
                                            setActivityPanel("menu");
                                            setView("activity");
                                        }}
                                    >
                                        <View style={styles.settingsActionIcon}>
                                            <Ionicons name="bar-chart-outline" size={22} color={colors.text} />
                                        </View>
                                        <View style={styles.settingsActionCopy}>
                                            <Text style={styles.settingsActionTitle}>My activity</Text>
                                            <Text style={styles.settingsActionSubtitle}>
                                                Posts and votes
                                            </Text>
                                        </View>
                                        <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
                                    </TouchableOpacity>
                                </>
                            ) : null}

                            {showEditProfileSetting ? (
                                <>
                                    <Text style={styles.settingsSectionTitle}>Your account</Text>
                                    <TouchableOpacity
                                        activeOpacity={0.84}
                                        style={styles.settingsAction}
                                        onPress={handleEditProfile}
                                    >
                                        <View style={styles.settingsActionIcon}>
                                            <Ionicons name="person-outline" size={22} color={colors.text} />
                                        </View>
                                        <View style={styles.settingsActionCopy}>
                                            <Text style={styles.settingsActionTitle}>Edit profile</Text>
                                            <Text style={styles.settingsActionSubtitle}>
                                                Update your personal details
                                            </Text>
                                        </View>
                                        <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
                                    </TouchableOpacity>
                                </>
                            ) : null}

                            {showSubscriptionSetting ? (
                                <SubscriptionSettingsSection onMessage={setToastMsg} />
                            ) : null}

                            {showDarkModeSetting ? (
                                <>
                                    <Text style={styles.settingsSectionTitle}>Your app and media</Text>
                                    <View style={styles.settingsAction}>
                                        <View style={styles.settingsActionIcon}>
                                            <Ionicons
                                                name={colorScheme === "dark" ? "moon-outline" : "sunny-outline"}
                                                size={22}
                                                color={colors.text}
                                            />
                                        </View>
                                        <View style={styles.settingsActionCopy}>
                                            <Text style={styles.settingsActionTitle}>Dark mode</Text>
                                            <Text style={styles.settingsActionSubtitle}>
                                                {colorScheme === "dark"
                                                    ? "Dark appearance is enabled"
                                                    : "Light appearance is enabled"}
                                            </Text>
                                        </View>
                                        <Switch
                                            accessibilityLabel="Dark theme"
                                            value={colorScheme === "dark"}
                                            onValueChange={handleThemeToggle}
                                            trackColor={{
                                                false: colors.inactive,
                                                true: colors.accentBorder,
                                            }}
                                            thumbColor={
                                                colorScheme === "dark"
                                                    ? colors.accent
                                                    : colors.textMuted
                                            }
                                            ios_backgroundColor={colors.inactive}
                                        />
                                    </View>
                                </>
                            ) : null}

                            {showAuraReminderSetting ? (
                                <>
                                    <Text style={styles.settingsSectionTitle}>Notifications</Text>
                                    <View style={styles.settingsAction}>
                                        <View style={styles.settingsActionIcon}>
                                            <Ionicons
                                                name="notifications-outline"
                                                size={22}
                                                color={colors.text}
                                            />
                                        </View>
                                        <View style={styles.settingsActionCopy}>
                                            <Text style={styles.settingsActionTitle}>
                                                Daily progress reminder
                                            </Text>
                                            <Text style={styles.settingsActionSubtitle}>
                                                One evening check-in, plus a comeback reminder after a week away.
                                            </Text>
                                            {isAuraReminderEnabled ? (
                                                <TouchableOpacity
                                                    accessibilityRole="button"
                                                    disabled={isAuraReminderUpdating}
                                                    onPress={() => {
                                                        void handleAuraReminderTest();
                                                    }}
                                                >
                                                    <Text style={styles.settingsTestAction}>
                                                        Test now
                                                    </Text>
                                                </TouchableOpacity>
                                            ) : null}
                                        </View>
                                        <Switch
                                            accessibilityLabel="Aurax Fit Reminder"
                                            disabled={
                                                isAuraReminderLoading ||
                                                isAuraReminderUpdating
                                            }
                                            value={isAuraReminderEnabled}
                                            onValueChange={(value) => {
                                                void handleAuraReminderToggle(value);
                                            }}
                                            trackColor={{
                                                false: colors.inactive,
                                                true: colors.accentBorder,
                                            }}
                                            thumbColor={
                                                isAuraReminderEnabled
                                                    ? colors.accent
                                                    : colors.textMuted
                                            }
                                            ios_backgroundColor={colors.inactive}
                                        />
                                    </View>
                                    <View style={styles.settingsAction}>
                                        <View style={styles.settingsActionIcon}>
                                            <Ionicons
                                                name="megaphone-outline"
                                                size={22}
                                                color={colors.text}
                                            />
                                        </View>
                                        <View style={styles.settingsActionCopy}>
                                            <Text style={styles.settingsActionTitle}>
                                                Community and product updates
                                            </Text>
                                            <Text style={styles.settingsActionSubtitle}>
                                                Optional announcements and social updates. You can turn these off anytime.
                                            </Text>
                                        </View>
                                        <Switch
                                            accessibilityLabel="Community and product updates"
                                            disabled={isAuraReminderLoading || isPushUpdatesUpdating}
                                            value={isPushUpdatesEnabled}
                                            onValueChange={(value) => {
                                                void handlePushUpdatesToggle(value);
                                            }}
                                            trackColor={{
                                                false: colors.inactive,
                                                true: colors.accentBorder,
                                            }}
                                            thumbColor={
                                                isPushUpdatesEnabled
                                                    ? colors.accent
                                                    : colors.textMuted
                                            }
                                            ios_backgroundColor={colors.inactive}
                                        />
                                    </View>
                                </>
                            ) : null}

                            {showPrivateAccountSetting ? (
                                <>
                                    <Text style={styles.settingsSectionTitle}>Who can see your content</Text>
                                    <View style={styles.settingsAction}>
                                        <View style={styles.settingsActionIcon}>
                                            <Ionicons
                                                name={isPrivateAccount ? "lock-closed-outline" : "lock-open-outline"}
                                                size={22}
                                                color={colors.text}
                                            />
                                        </View>
                                        <View style={styles.settingsActionCopy}>
                                            <Text style={styles.settingsActionTitle}>Private account</Text>
                                            <Text style={styles.settingsActionSubtitle}>
                                                {isPrivateAccount
                                                    ? "Others see only your name, level and streak"
                                                    : "Others can see your full profile and posts"}
                                            </Text>
                                        </View>
                                        <Switch
                                            accessibilityLabel="Private account"
                                            disabled={updatePrivacyMutation.isPending}
                                            value={isPrivateAccount}
                                            onValueChange={(value) => {
                                                void handlePrivacyToggle(value);
                                            }}
                                            trackColor={{
                                                false: colors.inactive,
                                                true: colors.accentBorder,
                                            }}
                                            thumbColor={
                                                isPrivateAccount ? colors.accent : colors.textMuted
                                            }
                                            ios_backgroundColor={colors.inactive}
                                        />
                                    </View>
                                    <TouchableOpacity
                                        style={styles.settingsAction}
                                        activeOpacity={0.82}
                                        accessibilityRole="button"
                                        accessibilityLabel="Manage blocked accounts"
                                        onPress={() => setIsBlockedUsersVisible(true)}
                                    >
                                        <View style={styles.settingsActionIcon}>
                                            <Ionicons name="ban-outline" size={22} color={colors.text} />
                                        </View>
                                        <View style={styles.settingsActionCopy}>
                                            <Text style={styles.settingsActionTitle}>Blocked accounts</Text>
                                            <Text style={styles.settingsActionSubtitle}>
                                                Review or unblock people you have blocked.
                                            </Text>
                                        </View>
                                        <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
                                    </TouchableOpacity>
                                </>
                            ) : null}

                            {showLogoutSetting ? (
                                <>
                                    <Text style={styles.settingsSectionTitle}>Login</Text>
                                    <TouchableOpacity
                                        activeOpacity={0.84}
                                        style={[styles.settingsAction, styles.logoutAction]}
                                        onPress={() => setIsLogoutConfirmationVisible(true)}
                                    >
                                        <View style={styles.settingsActionIcon}>
                                            <Ionicons name="log-out-outline" size={22} color={colors.text} />
                                        </View>
                                        <View style={styles.settingsActionCopy}>
                                            <Text style={styles.settingsActionTitle}>Log out</Text>
                                            <Text style={styles.settingsActionSubtitle}>
                                                Sign out from this device
                                            </Text>
                                        </View>
                                        <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
                                    </TouchableOpacity>
                                </>
                            ) : null}

                            {showDeleteAccountSetting ? (
                                <>
                                    <Text style={styles.settingsSectionTitle}>Account ownership and control</Text>
                                    <TouchableOpacity
                                        activeOpacity={0.84}
                                        style={[styles.settingsAction, styles.logoutAction]}
                                        onPress={() => setIsDeleteAccountVisible(true)}
                                    >
                                        <View style={[styles.settingsActionIcon, styles.logoutActionIcon]}>
                                            <Ionicons name="trash-outline" size={22} color={colors.danger} />
                                        </View>
                                        <View style={styles.settingsActionCopy}>
                                            <Text style={[styles.settingsActionTitle, styles.logoutActionTitle]}>
                                                Delete account
                                            </Text>
                                            <Text style={styles.settingsActionSubtitle}>
                                                Permanently remove your account
                                            </Text>
                                        </View>
                                        <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
                                    </TouchableOpacity>
                                </>
                            ) : null}

                            {!hasSettingsSearchResults ? (
                                <Text style={styles.settingsEmptySearchText}>
                                    No results found.
                                </Text>
                            ) : null}
                        </>
                    ) : activityPanel === "menu" ? (
                        <>
                            <Text style={styles.settingsSectionTitle}>Content you shared</Text>
                            <TouchableOpacity
                                activeOpacity={0.84}
                                style={styles.settingsAction}
                                onPress={() => setActivityPanel("posts")}
                            >
                                <View style={styles.settingsActionIcon}>
                                    <Ionicons name="reader-outline" size={22} color={colors.text} />
                                </View>
                                <View style={styles.settingsActionCopy}>
                                    <Text style={styles.settingsActionTitle}>My posts</Text>
                                    <Text style={styles.settingsActionSubtitle}>
                                        {myPostsCountLabel}
                                    </Text>
                                </View>
                                <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
                            </TouchableOpacity>

                            <Text style={styles.settingsSectionTitle}>Interactions</Text>
                            <TouchableOpacity
                                activeOpacity={0.84}
                                style={styles.settingsAction}
                                onPress={() => {
                                    void handleShowMyVotes();
                                }}
                            >
                                <View style={styles.settingsActionIcon}>
                                    <Ionicons name="heart-outline" size={22} color={colors.text} />
                                </View>
                                <View style={styles.settingsActionCopy}>
                                    <Text style={styles.settingsActionTitle}>My votes</Text>
                                    <Text style={styles.settingsActionSubtitle}>
                                        Posts you voted on
                                    </Text>
                                </View>
                                <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
                            </TouchableOpacity>

                            <Text style={styles.settingsSectionTitle}>Saved</Text>
                            <TouchableOpacity
                                activeOpacity={0.84}
                                style={styles.settingsAction}
                                onPress={() => setActivityPanel("saved")}
                            >
                                <View style={styles.settingsActionIcon}>
                                    <Ionicons name="bookmark-outline" size={22} color={colors.text} />
                                </View>
                                <View style={styles.settingsActionCopy}>
                                    <Text style={styles.settingsActionTitle}>Saved posts</Text>
                                    <Text style={styles.settingsActionSubtitle}>
                                        {savedPosts.length} {savedPosts.length === 1 ? "post" : "posts"}
                                    </Text>
                                </View>
                                <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
                            </TouchableOpacity>
                        </>
                    ) : (
                        <>
                            {activityPanel === "saved" ? (
                                <View style={styles.settingsFeedList}>
                                    <View style={[styles.postsHeader, styles.settingsFeedHeader]}>
                                        <Text style={styles.postsTitle}>Saved posts</Text>
                                        <Text style={styles.postsCount}>
                                            {savedPosts.length} {savedPosts.length === 1 ? "post" : "posts"}
                                        </Text>
                                    </View>
                                    {savedPosts.length === 0 ? (
                                        <Text style={styles.emptyText}>No saved posts yet</Text>
                                    ) : (
                                        savedPosts.map(({ post }) => (
                                            <View key={post.id} style={styles.settingsFeedItem}>
                                                <SavablePostCard
                                                    post={post}
                                                    initials={getInitials(post.username)}
                                                    onToggleSaved={(saved) =>
                                                        setToastMsg(
                                                            saved
                                                                ? "Saved to your collection"
                                                                : "Removed from saved"
                                                        )
                                                    }
                                                />
                                            </View>
                                        ))
                                    )}
                                </View>
                            ) : activityPanel === "posts" ? (
                                <View style={styles.settingsFeedList}>
                                    <View style={[styles.postsHeader, styles.settingsFeedHeader]}>
                                        <Text style={styles.postsTitle}>My Posts</Text>
                                        <Text style={styles.postsCount}>
                                            {myPostsCountLabel}
                                        </Text>
                                    </View>
                                    {myPostsQuery.isLoading && myFeedPosts.length === 0 ? (
                                        <View style={styles.catalogLoadingRow}>
                                            <ActivityIndicator color={colors.accent} size="small" />
                                            <Text style={styles.catalogLoadingText}>Loading your posts</Text>
                                        </View>
                                    ) : myPostsQuery.isError && myFeedPosts.length === 0 ? (
                                        <Text style={styles.activityStateText}>
                                            {getMutationMessage(myPostsQuery.error, "Could not load your posts.")}
                                        </Text>
                                    ) : myFeedPosts.length === 0 ? (
                                        <Text style={styles.emptyText}>No posts yet</Text>
                                    ) : (
                                        myFeedPosts.map((post) => (
                                            <View key={post.id} style={styles.settingsFeedItem}>
                                                <PostCardWithAuthorBanner
                                                    post={post}
                                                    initials={getInitials(post.username)}
                                                    onMore={() => {
                                                        const ownedPost = getOwnedPostById(post.id);
                                                        if (ownedPost) {
                                                            openEditPost(ownedPost);
                                                        }
                                                    }}
                                                />
                                                <View style={styles.settingsFeedActions}>
                                                    <TouchableOpacity
                                                        style={styles.postActionButton}
                                                        onPress={() => {
                                                            const ownedPost = getOwnedPostById(post.id);
                                                            if (ownedPost) {
                                                                openEditPost(ownedPost);
                                                            }
                                                        }}
                                                    >
                                                        <Text style={styles.postActionText}>Edit</Text>
                                                    </TouchableOpacity>
                                                    <TouchableOpacity
                                                        style={[styles.postActionButton, styles.deletePostButton]}
                                                        onPress={() => {
                                                            const ownedPost = getOwnedPostById(post.id);
                                                            if (ownedPost) {
                                                                openDeletePost(ownedPost);
                                                            }
                                                        }}
                                                        disabled={deletingPostId === post.id}
                                                    >
                                                        <Text style={[styles.postActionText, styles.deletePostText]}>
                                                            {deletingPostId === post.id ? "Deleting" : "Delete"}
                                                        </Text>
                                                    </TouchableOpacity>
                                                </View>
                                            </View>
                                        ))
                                    )}
                                </View>
                            ) : isVotedPostsLoading ? (
                                <ProfilePostsList
                                    title="My Votes"
                                    countLabel="Loading"
                                    emptyText=""
                                    posts={[]}
                                    isLoading
                                />
                            ) : votedPostsError ? (
                                <Text style={styles.activityStateText}>
                                    {votedPostsError}
                                </Text>
                            ) : (
                                <ProfilePostsList
                                    title="My Votes"
                                    countLabel={`${votedPostItems.length} posts`}
                                    emptyText="No voted posts yet"
                                    posts={votedPostItems}
                                />
                            )}
                        </>
                    )}
                </ScrollView>
            </View>

            <Modal
                visible={isBlockedUsersVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setIsBlockedUsersVisible(false)}
            >
                <View style={styles.modalBackdrop}>
                    <View style={[styles.editModalCard, { maxHeight: "75%" }]}>
                        <View style={styles.settingsSheetHeader}>
                            <View style={styles.settingsActionCopy}>
                                <Text style={styles.editModalTitle}>Blocked accounts</Text>
                                <Text style={styles.settingsActionSubtitle}>
                                    Blocked people cannot view or interact with your profile content.
                                </Text>
                            </View>
                            <TouchableOpacity
                                style={styles.settingsHeaderBackButton}
                                accessibilityRole="button"
                                accessibilityLabel="Close blocked accounts"
                                onPress={() => setIsBlockedUsersVisible(false)}
                            >
                                <Ionicons name="close" size={22} color={colors.text} />
                            </TouchableOpacity>
                        </View>

                        {blockedUsersQuery.isLoading ? (
                            <ActivityIndicator style={{ marginVertical: 28 }} color={colors.accent} />
                        ) : blockedUsersQuery.isError ? (
                            <View style={{ paddingVertical: 24 }}>
                                <Text style={styles.emptyText}>Could not load blocked accounts.</Text>
                                <TouchableOpacity
                                    style={[styles.cancelEditButton, { flex: 0, minHeight: 40 }]}
                                    onPress={() => void blockedUsersQuery.refetch()}
                                >
                                    <Text style={styles.cancelEditText}>Try again</Text>
                                </TouchableOpacity>
                            </View>
                        ) : (blockedUsersQuery.data?.users.length ?? 0) === 0 ? (
                            <Text style={[styles.emptyText, { paddingVertical: 28 }]}>No blocked accounts</Text>
                        ) : (
                            <ScrollView showsVerticalScrollIndicator={false}>
                                {blockedUsersQuery.data?.users.map((blockedUser) => (
                                    <View key={blockedUser.userId} style={styles.settingsAction}>
                                        <AvatarWithFrame
                                            avatarUrl={blockedUser.avatarUrl}
                                            frame={blockedUser.activeFrame}
                                            initials={getInitials(blockedUser.username)}
                                            size={40}
                                        />
                                        <View style={styles.settingsActionCopy}>
                                            <Text style={styles.settingsActionTitle}>{blockedUser.username}</Text>
                                            <Text style={styles.settingsActionSubtitle}>Blocked</Text>
                                        </View>
                                        <TouchableOpacity
                                            style={[styles.cancelEditButton, { flex: 0, minHeight: 38 }]}
                                            disabled={Boolean(unblockingUserId)}
                                            onPress={() => void handleUnblockUser(blockedUser.userId)}
                                        >
                                            {unblockingUserId === blockedUser.userId ? (
                                                <ActivityIndicator size="small" color={colors.accent} />
                                            ) : (
                                                <Text style={styles.cancelEditText}>Unblock</Text>
                                            )}
                                        </TouchableOpacity>
                                    </View>
                                ))}
                            </ScrollView>
                        )}
                    </View>
                </View>
            </Modal>

            <Modal
                visible={!!editingPost}
                transparent
                animationType="fade"
                onRequestClose={closeEditPost}
            >
                <View style={styles.modalBackdrop}>
                    <View style={styles.editModalCard}>
                        <Text style={styles.editModalTitle}>Edit Post</Text>
                        <Text style={styles.editFieldLabel}>Tag</Text>
                        {editingPost?.postType === "workout" ? (
                            <View style={styles.editTagSelector}>
                                <Text style={styles.editFieldLabel}>Workout (locked)</Text>
                            </View>
                        ) : (
                            <View style={styles.editTagSelector}>
                                <TagSelector
                                    options={POST_TAGS}
                                    value={editTitle || null}
                                    onChange={setEditTitle}
                                    disabled={savingPost}
                                />
                            </View>
                        )}
                        <TextInput
                            value={editDescription}
                            onChangeText={setEditDescription}
                            placeholder={editingPost?.postType === "workout" ? "Workout caption" : "Post description"}
                            placeholderTextColor={colors.textSecondary}
                            style={[styles.editInput, styles.editTextArea]}
                            multiline
                            maxLength={editingPost?.postType === "workout" ? 500 : undefined}
                            textAlignVertical="top"
                        />
                        <View style={styles.editActions}>
                            <TouchableOpacity style={styles.cancelEditButton} onPress={closeEditPost}>
                                <Text style={styles.cancelEditText}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity style={styles.saveEditButton} onPress={handleSavePost} disabled={savingPost}>
                                <Text style={styles.saveEditText}>{savingPost ? "Saving..." : "Save"}</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>

            <Modal
                visible={!!postPendingDelete}
                transparent
                animationType="fade"
                onRequestClose={closeDeletePost}
            >
                <View style={styles.modalBackdrop}>
                    <View style={styles.confirmModalCard}>
                        <Text style={styles.editModalTitle}>Delete Post?</Text>
                        <Text style={styles.deleteConfirmText}>
                            Are you sure you want to delete this post? This action cannot be undone.
                        </Text>
                        {postPendingDelete && (
                            <Text style={styles.deleteConfirmTitle} numberOfLines={2}>
                                {postPendingDelete.title}
                            </Text>
                        )}
                        <View style={styles.editActions}>
                            <TouchableOpacity style={styles.cancelEditButton} onPress={closeDeletePost}>
                                <Text style={styles.cancelEditText}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={styles.confirmDeleteButton}
                                onPress={handleDeletePost}
                                disabled={!!deletingPostId}
                            >
                                <Text style={styles.confirmDeleteText}>
                                    {deletingPostId ? "Deleting..." : "Delete"}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>

            <Modal
                visible={isDeleteAccountVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setIsDeleteAccountVisible(false)}
            >
                <View style={styles.modalBackdrop}>
                    <View style={styles.confirmModalCard}>
                        <Text style={styles.editModalTitle}>Delete Account?</Text>
                        <Text style={styles.deleteConfirmText}>
                            This will permanently delete your account and sign you out.
                        </Text>
                        <TouchableOpacity
                            accessibilityRole="link"
                            onPress={() => openLegalLink(LEGAL_LINKS.accountDeletion)}
                            hitSlop={8}
                        >
                            <Text style={styles.settingsTestAction}>
                                Account deletion request page
                            </Text>
                        </TouchableOpacity>
                        <View style={styles.editActions}>
                            <TouchableOpacity
                                style={styles.cancelEditButton}
                                disabled={deleteAccountMutation.isPending}
                                onPress={() => setIsDeleteAccountVisible(false)}
                            >
                                <Text style={styles.cancelEditText}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={styles.confirmDeleteButton}
                                disabled={deleteAccountMutation.isPending}
                                onPress={handleConfirmDeleteAccount}
                            >
                                <Text style={styles.confirmDeleteText}>
                                    {deleteAccountMutation.isPending ? "Deleting..." : "Delete"}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>

            <Modal
                visible={isEditProfileVisible}
                transparent
                animationType="fade"
                onRequestClose={closeEditProfile}
            >
                <View style={[styles.modalBackdrop, styles.editProfileBackdrop]}>
                    <View style={styles.editProfileCard}>
                        <View style={styles.editProfileHandle} />
                        <View style={styles.editProfileHeader}>
                            <View>
                                <Text style={styles.editProfileTitle}>Edit Profile</Text>
                                <Text style={styles.editProfileSubtitle}>
                                    Update your identity and profile style
                                </Text>
                            </View>
                            <TouchableOpacity
                                accessibilityRole="button"
                                accessibilityLabel="Close edit profile"
                                style={[
                                    styles.editProfileCloseButton,
                                    isProfileStyleUpdating && styles.editProfileCloseButtonDisabled,
                                ]}
                                disabled={isProfileStyleUpdating}
                                onPress={closeEditProfile}
                            >
                                <Ionicons name="close" size={18} color={colors.textSecondary} />
                            </TouchableOpacity>
                        </View>

                        <ScrollView
                            keyboardShouldPersistTaps="handled"
                            showsVerticalScrollIndicator={false}
                            contentContainerStyle={styles.editProfileScroll}
                        >
                            <View style={styles.editPreviewCard}>
                                <View style={styles.editPreviewBanner}>
                                    {profilePreviewBannerUrl ? (
                                        <Image
                                            source={{ uri: profilePreviewBannerUrl }}
                                            resizeMode="cover"
                                            style={styles.editPreviewBannerImage}
                                        />
                                    ) : (
                                        <View style={styles.editPreviewBannerEmpty}>
                                            <Ionicons name="image-outline" size={22} color={colors.textSecondary} />
                                        </View>
                                    )}
                                    <View style={styles.editPreviewScrim} />
                                    <View style={styles.editPreviewTopRow}>
                                        <View style={styles.editPreviewPill}>
                                            <Ionicons name="image-outline" size={12} color={colors.accent} />
                                            <Text style={styles.editPreviewPillText} numberOfLines={1}>
                                                {activeBannerLabel}
                                            </Text>
                                        </View>
                                        <View style={styles.editPreviewPill}>
                                            <Ionicons name="albums-outline" size={12} color={colors.accent} />
                                            <Text style={styles.editPreviewPillText}>
                                                {ownedBanners.length} banners
                                            </Text>
                                        </View>
                                    </View>
                                    <View style={styles.editPreviewBody}>
                                        <View style={styles.editPreviewAvatarWrap}>
                                            <AvatarWithFrame
                                                avatarUrl={profile?.avatarUrl}
                                                frame={profilePreviewFrame}
                                                initials={profilePreviewInitials}
                                                size={64}
                                            />
                                        </View>
                                        <View style={styles.editPreviewCopy}>
                                            <Text style={styles.editPreviewName} numberOfLines={1}>
                                                {profilePreviewName}
                                            </Text>
                                            <Text style={styles.editPreviewMeta} numberOfLines={1}>
                                                {profilePreviewEmail}
                                            </Text>
                                            <View style={styles.editPreviewStatRow}>
                                                <View style={styles.editPreviewStat}>
                                                    <Text style={styles.editPreviewStatValue}>{ownedFrames.length}</Text>
                                                    <Text style={styles.editPreviewStatLabel}>Frames</Text>
                                                </View>
                                                <View style={styles.editPreviewStat}>
                                                    <Text style={styles.editPreviewStatValue}>{ownedBanners.length}</Text>
                                                    <Text style={styles.editPreviewStatLabel}>Banners</Text>
                                                </View>
                                            </View>
                                        </View>
                                    </View>
                                </View>
                            </View>

                            <View style={styles.editFieldGroup}>
                                <View style={styles.customizationHeader}>
                                    <View>
                                        <Text style={styles.editProfileSectionTitle}>Profile Details</Text>
                                        <Text style={styles.editProfileSectionSubtitle}>
                                            Name and email update when you save
                                        </Text>
                                    </View>
                                </View>
                                <Text style={styles.editFieldLabel}>Name</Text>
                                <TextInput
                                    value={profileNameDraft}
                                    onChangeText={setProfileNameDraft}
                                    placeholder="Your name"
                                    placeholderTextColor={colors.textSecondary}
                                    style={styles.editInput}
                                />
                                <Text style={styles.editFieldLabel}>Email</Text>
                                <View style={styles.editReadonlyField}>
                                    <Text style={styles.editReadonlyText} numberOfLines={1}>
                                        {profile?.email}
                                    </Text>
                                    <Ionicons
                                        name="lock-closed"
                                        size={14}
                                        color={colors.textSecondary}
                                    />
                                </View>
                            </View>

                            <View style={styles.uploadButtonRow}>
                                <ImageUploadButton
                                    label={uploadAvatarMutation.isPending ? "Uploading..." : "Upload avatar"}
                                    iconName="person-circle-outline"
                                    aspect={[1, 1]}
                                    disabled={uploadAvatarMutation.isPending || removeAvatarMutation.isPending}
                                    onImagePicked={handleAvatarPicked}
                                    onError={setToastMsg}
                                />
                                <TouchableOpacity
                                    accessibilityRole="button"
                                    accessibilityLabel="Remove profile picture"
                                    activeOpacity={0.84}
                                    disabled={!profile?.avatarUrl || isProfileStyleUpdating}
                                    style={[
                                        styles.removeAvatarButton,
                                        (!profile?.avatarUrl || isProfileStyleUpdating) && styles.removeAvatarButtonDisabled,
                                    ]}
                                    onPress={confirmRemoveAvatar}
                                >
                                    {removeAvatarMutation.isPending ? (
                                        <ActivityIndicator size="small" color={colors.danger} />
                                    ) : (
                                        <Ionicons name="trash-outline" size={17} color={colors.danger} />
                                    )}
                                    <Text style={styles.removeAvatarButtonText}>
                                        {removeAvatarMutation.isPending ? "Removing..." : "Remove picture"}
                                    </Text>
                                </TouchableOpacity>
                                {/* Banner uploading is web/admin-only (Rewards banners in
                                    the dashboard); the app only equips owned banners. */}
                            </View>

                            <View style={styles.customizationSection}>
                                <View style={styles.customizationHeader}>
                                    <View style={styles.customizationHeaderCopy}>
                                        <Text style={styles.editProfileSectionTitle}>Banners</Text>
                                        <Text style={styles.editProfileSectionSubtitle}>
                                            {ownedBanners.length} owned, {activeBannerLabel} selected
                                        </Text>
                                    </View>
                                    <View style={styles.collectionCountPill}>
                                        <Ionicons name="images-outline" size={13} color={colors.accent} />
                                        <Text style={styles.collectionCountText}>{ownedBanners.length}</Text>
                                    </View>
                                </View>

                                <TouchableOpacity
                                    activeOpacity={0.84}
                                    style={[
                                        styles.clearStyleButton,
                                        isNoBannerSelected && styles.clearStyleButtonActive,
                                    ]}
                                    disabled={isProfileSavePending || isNoBannerSelected}
                                    onPress={() => handleSelectBanner(null)}
                                >
                                    <View style={styles.clearStyleIcon}>
                                        <Ionicons
                                            name={isNoBannerSelected ? "checkmark-circle" : "remove-circle-outline"}
                                            size={18}
                                            color={isNoBannerSelected ? colors.accent : colors.textSecondary}
                                        />
                                    </View>
                                    <View style={styles.clearStyleCopy}>
                                        <Text style={styles.clearStyleTitle}>No banner</Text>
                                        <Text style={styles.clearStyleSubtitle}>
                                            Keep the default profile background
                                        </Text>
                                    </View>
                                    <Text style={styles.clearStyleActionText}>
                                        {isNoBannerSelected ? "Selected" : "Clear"}
                                    </Text>
                                </TouchableOpacity>

                                {shopQuery.isLoading ? (
                                    <View style={styles.catalogLoadingRow}>
                                        <ActivityIndicator color={colors.accent} size="small" />
                                        <Text style={styles.catalogLoadingText}>Loading owned banners</Text>
                                    </View>
                                ) : null}

                                <ScrollView
                                    horizontal
                                    showsHorizontalScrollIndicator={false}
                                    contentContainerStyle={styles.bannerCatalogRow}
                                >
                                    {ownedBanners.map((banner) => {
                                        const isActive =
                                            profileBannerDraftId === undefined
                                                ? Boolean(banner.imageUrl) && banner.imageUrl === profile?.bannerUrl
                                                : profileBannerDraftId === banner.id;
                                        const isUnavailable = !banner.imageUrl;
                                        const isDisabled = isProfileSavePending || isActive || isUnavailable;

                                        return (
                                            <TouchableOpacity
                                                key={banner.id}
                                                activeOpacity={0.84}
                                                style={[
                                                    styles.bannerCatalogItem,
                                                    isActive && styles.catalogItemSelected,
                                                    isUnavailable && styles.catalogItemDisabled,
                                                ]}
                                                disabled={isDisabled}
                                                onPress={() => handleSelectBanner(banner.id)}
                                            >
                                                <View style={styles.bannerCatalogPreview}>
                                                    {banner.imageUrl ? (
                                                        <Image
                                                            source={{ uri: banner.imageUrl }}
                                                            resizeMode="cover"
                                                            style={styles.bannerCatalogImage}
                                                        />
                                                    ) : (
                                                        <View style={styles.bannerCatalogEmpty}>
                                                            <Ionicons
                                                                name="image-outline"
                                                                size={22}
                                                                color={colors.textSecondary}
                                                            />
                                                        </View>
                                                    )}
                                                    {isActive ? (
                                                        <View style={styles.catalogActiveBadge}>
                                                            <Ionicons name="checkmark" size={10} color={colors.onAccent} />
                                                            <Text style={styles.catalogActiveBadgeText}>Selected</Text>
                                                        </View>
                                                    ) : null}
                                                </View>
                                                <Text style={styles.bannerCatalogTitle} numberOfLines={1}>
                                                    {banner.title}
                                                </Text>
                                                <Text style={styles.bannerCatalogSubtitle} numberOfLines={2}>
                                                    {isUnavailable ? "Image unavailable" : banner.subtitle}
                                                </Text>
                                                <View style={[
                                                    styles.catalogActionPill,
                                                    isActive && styles.catalogActionPillActive,
                                                ]}>
                                                    <Text style={[
                                                        styles.catalogActionText,
                                                        isActive && styles.catalogActionTextActive,
                                                    ]}>
                                                        {isActive ? "Selected" : "Choose"}
                                                    </Text>
                                                </View>
                                            </TouchableOpacity>
                                        );
                                    })}
                                </ScrollView>
                                {!shopQuery.isLoading && ownedBanners.length === 0 ? (
                                    <View style={styles.catalogEmptyState}>
                                        <Ionicons name="images-outline" size={18} color={colors.textSecondary} />
                                        <Text style={styles.catalogEmptyText}>
                                            No owned banners yet. Unlock one in Rewards to activate it here.
                                        </Text>
                                    </View>
                                ) : null}
                            </View>

                            <View style={styles.customizationSection}>
                                <View style={styles.customizationHeader}>
                                    <View style={styles.customizationHeaderCopy}>
                                        <Text style={styles.editProfileSectionTitle}>Frames</Text>
                                        <Text style={styles.editProfileSectionSubtitle}>
                                            {ownedFrames.length} owned, {activeFrameLabel} selected
                                        </Text>
                                    </View>
                                    <View style={styles.collectionCountPill}>
                                        <Ionicons name="scan-outline" size={13} color={colors.accent} />
                                        <Text style={styles.collectionCountText}>{ownedFrames.length}</Text>
                                    </View>
                                </View>

                                {profileFramesQuery.isLoading ? (
                                    <View style={styles.catalogLoadingRow}>
                                        <ActivityIndicator color={colors.accent} size="small" />
                                        <Text style={styles.catalogLoadingText}>Loading owned frames</Text>
                                    </View>
                                ) : null}

                                <ScrollView
                                    horizontal
                                    showsHorizontalScrollIndicator={false}
                                    contentContainerStyle={styles.catalogRow}
                                >
                                    <TouchableOpacity
                                        activeOpacity={0.84}
                                        style={[
                                            styles.catalogItem,
                                            isNoFrameSelected && styles.catalogItemSelected,
                                        ]}
                                        disabled={isProfileSavePending || isNoFrameSelected}
                                        onPress={() => handleSelectFrame(null)}
                                    >
                                        <View style={styles.catalogEmptyThumb}>
                                            <Ionicons
                                                name={isNoFrameSelected ? "checkmark-circle" : "remove"}
                                                size={20}
                                                color={isNoFrameSelected ? colors.accent : colors.textSecondary}
                                            />
                                        </View>
                                        <Text style={styles.catalogItemText}>None</Text>
                                        <View style={[
                                            styles.catalogActionPill,
                                            isNoFrameSelected && styles.catalogActionPillActive,
                                        ]}>
                                            <Text style={[
                                                styles.catalogActionText,
                                                isNoFrameSelected && styles.catalogActionTextActive,
                                            ]}>
                                                {isNoFrameSelected ? "Selected" : "Clear"}
                                            </Text>
                                        </View>
                                    </TouchableOpacity>
                                    {ownedFrames.map((frame) => {
                                        const isActive =
                                            profileFrameDraftId === undefined
                                                ? profile?.activeFrame?.id === frame.id
                                                : profileFrameDraftId === frame.id;

                                        return (
                                            <TouchableOpacity
                                                key={frame.id}
                                                activeOpacity={0.84}
                                                style={[
                                                    styles.catalogItem,
                                                    isActive && styles.catalogItemSelected,
                                                ]}
                                                disabled={isProfileSavePending || isActive}
                                                onPress={() => handleSelectFrame(frame.id)}
                                            >
                                                <View style={styles.catalogThumb}>
                                                    <Image
                                                        source={{ uri: frame.imageUrl }}
                                                        resizeMode="contain"
                                                        style={styles.catalogImage}
                                                    />
                                                </View>
                                                <Text style={styles.catalogItemText} numberOfLines={1}>
                                                    {frame.name}
                                                </Text>
                                                <View style={[
                                                    styles.catalogActionPill,
                                                    isActive && styles.catalogActionPillActive,
                                                ]}>
                                                    <Text style={[
                                                        styles.catalogActionText,
                                                        isActive && styles.catalogActionTextActive,
                                                    ]}>
                                                        {isActive ? "Selected" : "Choose"}
                                                    </Text>
                                                </View>
                                            </TouchableOpacity>
                                        );
                                    })}
                                </ScrollView>
                                {!profileFramesQuery.isLoading && ownedFrames.length === 0 ? (
                                    <View style={styles.catalogEmptyState}>
                                        <Ionicons name="scan-outline" size={18} color={colors.textSecondary} />
                                        <Text style={styles.catalogEmptyText}>
                                            No owned frames yet. Unlock one in Rewards to activate it here.
                                        </Text>
                                    </View>
                                ) : null}
                            </View>
                        </ScrollView>

                        <View style={[styles.editActions, styles.editProfileActions]}>
                            <TouchableOpacity
                                activeOpacity={0.88}
                                style={styles.cancelEditButton}
                                onPress={closeEditProfile}
                            >
                                <Text style={styles.cancelEditText}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                activeOpacity={0.88}
                                style={[
                                    styles.saveEditButton,
                                    isProfileSavePending && styles.saveEditButtonDisabled,
                                ]}
                                onPress={() => void handleSaveProfile()}
                                disabled={isProfileSavePending}
                            >
                                {isProfileSavePending ? (
                                    <ActivityIndicator color={colors.onAccent} size="small" />
                                ) : (
                                    <Ionicons name="checkmark" size={17} color={colors.onAccent} />
                                )}
                                <Text style={styles.saveEditText}>
                                    {isProfileSavePending ? "Saving..." : "Save changes"}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>

            <Modal
                visible={isRemoveAvatarConfirmationVisible}
                transparent
                animationType="fade"
                onRequestClose={() => {
                    if (!removeAvatarMutation.isPending) {
                        setIsRemoveAvatarConfirmationVisible(false);
                    }
                }}
            >
                <View style={styles.modalBackdrop}>
                    <View style={styles.confirmModalCard}>
                        <View style={styles.removeAvatarConfirmIcon}>
                            <Ionicons name="trash-outline" size={24} color={colors.danger} />
                        </View>
                        <Text style={styles.editModalTitle}>Remove Profile Picture?</Text>
                        <Text style={styles.deleteConfirmText}>
                            This permanently deletes your current profile picture from your account.
                        </Text>
                        <View style={styles.editActions}>
                            <TouchableOpacity
                                style={styles.cancelEditButton}
                                disabled={removeAvatarMutation.isPending}
                                onPress={() => setIsRemoveAvatarConfirmationVisible(false)}
                            >
                                <Text style={styles.cancelEditText}>Keep Picture</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={styles.confirmDeleteButton}
                                disabled={removeAvatarMutation.isPending}
                                onPress={() => void handleRemoveAvatar()}
                            >
                                {removeAvatarMutation.isPending ? (
                                    <ActivityIndicator color={colors.onDanger} size="small" />
                                ) : (
                                    <Text style={styles.confirmDeleteText}>Remove</Text>
                                )}
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>
        </SafeAreaView>
    );
}
