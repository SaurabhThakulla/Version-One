import React, { useEffect, useState } from "react";
import axios from "axios";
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

import { getMyVotedPosts, type Post } from "../../api/posts";
import type { Profile, ProfileImagePayload } from "../../api/profile";
import ImageUploadButton from "../../components/profile/ImageUploadButton";
import PostCardWithAuthorBanner from "../../components/profile/PostCardWithAuthorBanner";
import ProfilePostsList, {
    ProfilePostListItem,
} from "../../components/profile/ProfilePostsList";
import TopToast from "../../components/TopToast";
import {
    useDeleteAccountMutation,
    useDeleteProfilePostMutation,
    useEditProfilePostMutation,
    useEquipProfileFrameMutation,
    useUpdatePrivacyMutation,
    useUpdateProfileMutation,
    useUploadProfileAvatarMutation,
    useUploadProfileBannerMutation,
} from "../../hooks/mutations/useProfileMutation";
import { useProfileQuery } from "../../hooks/queries/useProfileQuery";
import { useProfileFramesQuery } from "../../hooks/queries/useShopQuery";
import { queryClient } from "../../lib/queryClient";
import { useAuthStore } from "../../store/authStore";
import { useThemeStore } from "../../store/themeStore";
import { styles } from "../../styling/Page/profileStyles";
import { colors } from "../../styling/theme";
import type { RootStackParamList } from "../../types/types";
import {
    createNotificationChannel,
    getAuraReminderStatus,
    requestNotificationPermission,
    sendAuraReminderTestNotification,
    startAuraReminderNotification,
    stopAuraReminderNotification,
} from "../../services/notifications/auraReminderNotification";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;
type SettingsView = "settings" | "activity";
type ActivityPanel = "menu" | "posts" | "votes";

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
    const token = useAuthStore((state) => state.token);
    const clearToken = useAuthStore((state) => state.clearToken);
    const colorScheme = useThemeStore((state) => state.scheme);
    const setColorScheme = useThemeStore((state) => state.setScheme);
    const profileQuery = useProfileQuery();
    const profile = profileQuery.data?.profile ?? null;
    const deleteAccountMutation = useDeleteAccountMutation();
    const editPostMutation = useEditProfilePostMutation();
    const deletePostMutation = useDeleteProfilePostMutation();
    const updateProfileMutation = useUpdateProfileMutation();
    const uploadAvatarMutation = useUploadProfileAvatarMutation();
    const uploadBannerMutation = useUploadProfileBannerMutation();
    const equipFrameMutation = useEquipProfileFrameMutation();
    const updatePrivacyMutation = useUpdatePrivacyMutation();
    const [view, setView] = useState<SettingsView>("settings");
    const [activityPanel, setActivityPanel] = useState<ActivityPanel>("menu");
    const [settingsSearchQuery, setSettingsSearchQuery] = useState("");
    const [toastMsg, setToastMsg] = useState<string | null>(null);
    const [isEditProfileVisible, setIsEditProfileVisible] = useState(false);
    const [isDeleteAccountVisible, setIsDeleteAccountVisible] = useState(false);
    const [isLogoutConfirmationVisible, setIsLogoutConfirmationVisible] = useState(false);
    const [profileNameDraft, setProfileNameDraft] = useState("");
    const [profileEmailDraft, setProfileEmailDraft] = useState("");
    const [isAuraReminderEnabled, setIsAuraReminderEnabled] = useState(false);
    const [isAuraReminderLoading, setIsAuraReminderLoading] = useState(true);
    const [isAuraReminderUpdating, setIsAuraReminderUpdating] = useState(false);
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
    const savingPost = editPostMutation.isPending;

    useEffect(() => {
        if (typeof profile?.isPrivate === "boolean") {
            setIsPrivateAccount(profile.isPrivate);
        }
    }, [profile?.isPrivate]);

    useEffect(() => {
        let isMounted = true;

        const loadAuraReminderStatus = async () => {
            setIsAuraReminderLoading(true);
            const isEnabled = await getAuraReminderStatus();

            if (isMounted) {
                setIsAuraReminderEnabled(isEnabled);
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
        setIsEditProfileVisible(true);
    };

    const closeEditProfile = () => {
        if (
            updateProfileMutation.isPending ||
            uploadAvatarMutation.isPending ||
            uploadBannerMutation.isPending ||
            equipFrameMutation.isPending
        ) {
            return;
        }

        setIsEditProfileVisible(false);
    };

    const handleSaveProfile = async () => {
        if (!profile) return;

        const username = profileNameDraft.trim();
        const email = profileEmailDraft.trim();

        if (username.length < 3 || !email.includes("@")) {
            setToastMsg("Enter a valid name and email.");
            return;
        }

        try {
            const response = await updateProfileMutation.mutateAsync({
                username,
                email,
            });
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

    const handleBannerPicked = async (payload: ProfileImagePayload) => {
        try {
            const response = await uploadBannerMutation.mutateAsync(payload);
            setToastMsg(response.message || "Profile banner updated");
        } catch (error) {
            setToastMsg(getMutationMessage(error, "Could not upload banner."));
        }
    };

    const handleEquipFrame = async (frameId: string | null) => {
        try {
            const response = await equipFrameMutation.mutateAsync(frameId);
            setToastMsg(response.message || "Profile frame updated");
        } catch (error) {
            setToastMsg(getMutationMessage(error, "Could not equip frame."));
        }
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
                    setToastMsg("Allow notifications to enable AURA reminders.");
                    return;
                }

                await createNotificationChannel();
                await startAuraReminderNotification();
                setIsAuraReminderEnabled(true);
                setToastMsg("AURA reminders enabled.");
                return;
            }

            await stopAuraReminderNotification();
            setIsAuraReminderEnabled(false);
            setToastMsg("AURA reminders disabled.");
        } catch {
            const currentStatus = await getAuraReminderStatus();
            setIsAuraReminderEnabled(currentStatus);
            setToastMsg("Could not update AURA reminders. Please try again.");
        } finally {
            setIsAuraReminderUpdating(false);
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

    const myFeedPosts: Post[] = (profile?.posts ?? []).map((post) => ({
        id: post.id,
        title: post.title,
        description: post.description,
        imageUrl: post.imageUrl,
        userId: profile?.id ?? "",
        username: profile?.username ?? "You",
        authorRole: profile?.role ?? null,
        authorProfile: {
            avatarUrl: profile?.avatarUrl ?? null,
            bannerUrl: profile?.bannerUrl ?? null,
            activeFrame: profile?.activeFrame ?? null,
        },
        votes: post.votes,
        score: 0,
        userVoted: false,
        createdAt: post.createdAt,
        updatedAt: post.updatedAt,
    }));
    const ownedFrames = (profileFramesQuery.data?.frames ?? []).filter((frame) => frame.owned);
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
    const showDarkModeSetting = matchesSettingsSearch(
        "your app and media",
        "dark mode",
        "dark theme",
        "appearance"
    );
    const showAuraReminderSetting = matchesSettingsSearch(
        "notifications",
        "aura reminder",
        "progress reminders"
    );
    const showPrivateAccountSetting = matchesSettingsSearch(
        "who can see your content",
        "private account",
        "privacy"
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
                                                AURA reminder
                                            </Text>
                                            <Text style={styles.settingsActionSubtitle}>
                                                Get progress reminders every 3 hours.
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
                                            accessibilityLabel="AURA Reminder"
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
                                        {profile?.posts.length ?? 0} posts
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
                        </>
                    ) : (
                        <>
                            {activityPanel === "posts" ? (
                                <View style={styles.settingsFeedList}>
                                    <View style={[styles.postsHeader, styles.settingsFeedHeader]}>
                                        <Text style={styles.postsTitle}>My Posts</Text>
                                        <Text style={styles.postsCount}>
                                            {profile?.posts.length ?? 0} posts
                                        </Text>
                                    </View>
                                    {myFeedPosts.length === 0 ? (
                                        <Text style={styles.emptyText}>No posts yet</Text>
                                    ) : (
                                        myFeedPosts.map((post) => (
                                            <View key={post.id} style={styles.settingsFeedItem}>
                                                <PostCardWithAuthorBanner
                                                    post={post}
                                                    initials={getInitials(post.username)}
                                                    onMore={() => {
                                                        const ownedPost = profile?.posts.find((item) => item.id === post.id);
                                                        if (ownedPost) {
                                                            openEditPost(ownedPost);
                                                        }
                                                    }}
                                                />
                                                <View style={styles.settingsFeedActions}>
                                                    <TouchableOpacity
                                                        style={styles.postActionButton}
                                                        onPress={() => {
                                                            const ownedPost = profile?.posts.find((item) => item.id === post.id);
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
                                                            const ownedPost = profile?.posts.find((item) => item.id === post.id);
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
                                <View style={styles.activityState}>
                                    <ActivityIndicator color={colors.accent} />
                                </View>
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
                visible={!!editingPost}
                transparent
                animationType="fade"
                onRequestClose={closeEditPost}
            >
                <View style={styles.modalBackdrop}>
                    <View style={styles.editModalCard}>
                        <Text style={styles.editModalTitle}>Edit Post</Text>
                        <TextInput
                            value={editTitle}
                            onChangeText={setEditTitle}
                            placeholder="Post title"
                            placeholderTextColor={colors.textSecondary}
                            style={styles.editInput}
                        />
                        <TextInput
                            value={editDescription}
                            onChangeText={setEditDescription}
                            placeholder="Post description"
                            placeholderTextColor={colors.textSecondary}
                            style={[styles.editInput, styles.editTextArea]}
                            multiline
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
                    <View style={styles.editModalCard}>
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
                    <View style={styles.editModalCard}>
                        <Text style={styles.editModalTitle}>Delete Account?</Text>
                        <Text style={styles.deleteConfirmText}>
                            This will permanently delete your account and sign you out.
                        </Text>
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
                <View style={styles.modalBackdrop}>
                    <View style={styles.editProfileCard}>
                        <View style={styles.editProfileHeader}>
                            <View>
                                <Text style={styles.editModalTitle}>Edit Profile</Text>
                                <Text style={styles.editProfileSubtitle}>
                                    Update your identity and profile style
                                </Text>
                            </View>
                            <TouchableOpacity
                                accessibilityRole="button"
                                accessibilityLabel="Close edit profile"
                                style={styles.editProfileCloseButton}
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
                            <TextInput
                                value={profileNameDraft}
                                onChangeText={setProfileNameDraft}
                                placeholder="Name"
                                placeholderTextColor={colors.textSecondary}
                                style={styles.editInput}
                            />
                            <TextInput
                                value={profileEmailDraft}
                                onChangeText={setProfileEmailDraft}
                                placeholder="Email"
                                placeholderTextColor={colors.textSecondary}
                                autoCapitalize="none"
                                keyboardType="email-address"
                                style={styles.editInput}
                            />

                            <View style={styles.uploadButtonRow}>
                                <ImageUploadButton
                                    label={uploadAvatarMutation.isPending ? "Uploading..." : "Avatar"}
                                    iconName="person-circle-outline"
                                    aspect={[1, 1]}
                                    disabled={uploadAvatarMutation.isPending}
                                    onImagePicked={handleAvatarPicked}
                                    onError={setToastMsg}
                                />
                                <ImageUploadButton
                                    label={uploadBannerMutation.isPending ? "Uploading..." : "Banner"}
                                    iconName="image-outline"
                                    aspect={[16, 9]}
                                    disabled={uploadBannerMutation.isPending}
                                    onImagePicked={handleBannerPicked}
                                    onError={setToastMsg}
                                />
                            </View>

                            <Text style={styles.editProfileSectionTitle}>Frames</Text>
                            <ScrollView
                                horizontal
                                showsHorizontalScrollIndicator={false}
                                contentContainerStyle={styles.catalogRow}
                            >
                                <TouchableOpacity
                                    activeOpacity={0.84}
                                    style={[
                                        styles.catalogItem,
                                        !profile?.activeFrame && styles.catalogItemSelected,
                                    ]}
                                    disabled={equipFrameMutation.isPending}
                                    onPress={() => void handleEquipFrame(null)}
                                >
                                    <View style={styles.catalogEmptyThumb}>
                                        <Ionicons name="remove" size={20} color={colors.textSecondary} />
                                    </View>
                                    <Text style={styles.catalogItemText}>None</Text>
                                </TouchableOpacity>
                                {ownedFrames.map((frame) => (
                                    <TouchableOpacity
                                        key={frame.id}
                                        activeOpacity={0.84}
                                        style={[
                                            styles.catalogItem,
                                            profile?.activeFrame?.id === frame.id &&
                                                styles.catalogItemSelected,
                                        ]}
                                        disabled={equipFrameMutation.isPending}
                                        onPress={() => void handleEquipFrame(frame.id)}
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
                                    </TouchableOpacity>
                                ))}
                            </ScrollView>
                            {!profileFramesQuery.isLoading && ownedFrames.length === 0 ? (
                                <Text style={styles.catalogEmptyText}>No owned frames yet.</Text>
                            ) : null}
                        </ScrollView>

                        <View style={styles.editActions}>
                            <TouchableOpacity style={styles.cancelEditButton} onPress={closeEditProfile}>
                                <Text style={styles.cancelEditText}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={styles.saveEditButton}
                                onPress={() => void handleSaveProfile()}
                                disabled={updateProfileMutation.isPending}
                            >
                                <Text style={styles.saveEditText}>
                                    {updateProfileMutation.isPending ? "Saving..." : "Save"}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>
        </SafeAreaView>
    );
}
