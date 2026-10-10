import { useEffect, useState } from "react";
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

import type { ProfileImagePayload } from "../../api/profile";
import ImageUploadButton from "../../components/profile/ImageUploadButton";
import TopToast from "../../components/TopToast";
import {
    useDeleteAccountMutation,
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
import { queryClient } from "../../lib/queryClient";
import { useAuthStore } from "../../store/authStore";
import { useThemeStore } from "../../store/themeStore";
import { styles } from "../../styling/Page/profileStyles";
import { colors } from "../../styling/theme";
import type { RootStackParamList } from "../../types/types";
import AvatarWithFrame from "../../components/profile/AvatarWithFrame";
import {
    disableAllNotifications,
    enableAllNotifications,
    getNotificationsEnabled,
} from "../../services/notifications/notificationPreferences";
import { logAnalyticsEvent } from "../../services/analytics";
import { LEGAL_LINKS, openLegalLink } from "../../config/legalLinks";
import { SUPPORT_EMAIL, openIssueReportEmail } from "../../config/support";
import { getBlockedUsers, unblockUser } from "../../api/safety";

import SubscriptionSettingsSection from '../../components/SubscriptionSettingsSection';
import OfflineModeSettingsSection from '../../components/OfflineModeSettingsSection';
import { TUTORIALS } from "../../components/tutorial/tutorials";
import { useTutorialStore } from "../../store/tutorialStore";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

function getInitials(username: string) {
    return username.substring(0, 1).toUpperCase();
}

export default function SettingsScreen() {
    const navigation = useNavigation<NavigationProp>();
    const token = useAuthStore((state) => state.accessToken);
    const clearToken = useAuthStore((state) => state.clearToken);
    const colorScheme = useThemeStore((state) => state.scheme);
    const setColorScheme = useThemeStore((state) => state.setScheme);
    const profileQuery = useProfileQuery();
    const profile = profileQuery.data?.profile ?? null;
    const deleteAccountMutation = useDeleteAccountMutation();
    const updateProfileMutation = useUpdateProfileMutation();
    const uploadAvatarMutation = useUploadProfileAvatarMutation();
    const removeAvatarMutation = useRemoveProfileAvatarMutation();
    const uploadBannerMutation = useUploadProfileBannerMutation();
    const equipBannerMutation = useEquipProfileBannerMutation();
    const equipFrameMutation = useEquipProfileFrameMutation();
    const updatePrivacyMutation = useUpdatePrivacyMutation();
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
    // Covers the daily reminder and product updates together.
    const [isNotificationsEnabled, setIsNotificationsEnabled] = useState(false);
    const [isAuraReminderLoading, setIsAuraReminderLoading] = useState(true);
    const [isAuraReminderUpdating, setIsAuraReminderUpdating] = useState(false);
    const [isPrivateAccount, setIsPrivateAccount] = useState(false);
    const profileFramesQuery = useProfileFramesQuery(isEditProfileVisible);
    const shopQuery = useShopQuery(isEditProfileVisible);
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
        let isMounted = true;

        const loadAuraReminderStatus = async () => {
            setIsAuraReminderLoading(true);
            const isEnabled = await getNotificationsEnabled();

            if (isMounted) {
                setIsNotificationsEnabled(isEnabled);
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

    const handleSelectBanner = (bannerId: string | null) => {
        setProfileBannerDraftId(bannerId);
    };

    const handleSelectFrame = (frameId: string | null) => {
        setProfileFrameDraftId(frameId);
    };

    const handleThemeToggle = (useDarkTheme: boolean) => {
        void setColorScheme(useDarkTheme ? "dark" : "light");
    };

    // One switch for both the daily reminder and product updates.
    const handleNotificationsToggle = async (shouldEnable: boolean) => {
        if (isAuraReminderUpdating) return;

        setIsAuraReminderUpdating(true);

        try {
            if (shouldEnable) {
                const result = await enableAllNotifications();

                if (result === "permission-denied") {
                    setIsNotificationsEnabled(false);
                    setToastMsg("Allow notifications in device settings to turn these on.");
                    return;
                }

                setIsNotificationsEnabled(true);
                setToastMsg("Notifications enabled.");
            } else {
                await disableAllNotifications();
                setIsNotificationsEnabled(false);
                setToastMsg("Notifications disabled.");
            }

            void logAnalyticsEvent("notification_preference_changed", {
                notification_type: "all",
                enabled: shouldEnable,
            });
        } catch {
            setIsNotificationsEnabled(await getNotificationsEnabled());
            setToastMsg("Could not update notifications. Please try again.");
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
        } catch (error) {
            setToastMsg(getMutationMessage(error, "Could not unblock user."));
        } finally {
            setUnblockingUserId(null);
        }
    };

    const handleReportIssue = async () => {
        try {
            await openIssueReportEmail();
        } catch {
            // No mail app on the device: the address is still worth having.
            setToastMsg(`No email app found. Write to us at ${SUPPORT_EMAIL}.`);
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
    const showOfflineModeSetting = matchesSettingsSearch(
        "offline mode",
        "offline",
        "sync",
        "waiting to upload",
        "pending uploads",
        "connection"
    );
    const showTutorialsSetting = matchesSettingsSearch(
        "help",
        "tutorials",
        "how to",
        "guide",
        ...TUTORIALS.map((tutorial) => tutorial.title)
    );
    const showReportIssueSetting = matchesSettingsSearch(
        "help",
        "report an issue",
        "report issue",
        "bug",
        "problem",
        "feedback",
        "contact",
        "support",
        "email"
    );
    const showLogoutSetting = matchesSettingsSearch("login", "log out", "logout", "sign out");
    const showDeleteAccountSetting = matchesSettingsSearch(
        "account ownership and control",
        "delete account",
        "remove account"
    );
    const hasSettingsSearchResults = [
        showEditProfileSetting,
        showSubscriptionSetting,
        showDarkModeSetting,
        showAuraReminderSetting,
        showPrivateAccountSetting,
        showOfflineModeSetting,
        showTutorialsSetting,
        showReportIssueSetting,
        showLogoutSetting,
        showDeleteAccountSetting,
    ].some(Boolean);

    const settingsTitle = "Settings and activity";

    const handleHeaderBack = () => {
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

                <ScrollView
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={styles.settingsContent}
                >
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
                                        Notifications
                                    </Text>
                                    <Text style={styles.settingsActionSubtitle}>
                                        Daily progress reminders and occasional app updates.
                                    </Text>
                                </View>
                                <Switch
                                    accessibilityLabel="Notifications"
                                    disabled={
                                        isAuraReminderLoading ||
                                        isAuraReminderUpdating
                                    }
                                    value={isNotificationsEnabled}
                                    onValueChange={(value) => {
                                        void handleNotificationsToggle(value);
                                    }}
                                    trackColor={{
                                        false: colors.inactive,
                                        true: colors.accentBorder,
                                    }}
                                    thumbColor={
                                        isNotificationsEnabled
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

                    {showOfflineModeSetting ? <OfflineModeSettingsSection /> : null}

                    {showTutorialsSetting || showReportIssueSetting ? (
                        <>
                            <Text style={styles.settingsSectionTitle}>Help</Text>
                            {showTutorialsSetting ? TUTORIALS.map((tutorial) => (
                                <TouchableOpacity
                                    key={tutorial.id}
                                    activeOpacity={0.84}
                                    accessibilityRole="button"
                                    accessibilityLabel={`Tutorial: ${tutorial.title}`}
                                    style={styles.settingsAction}
                                    onPress={() => {
                                        // Runs on the real screen: start it, then
                                        // take the user to the tab it lives on.
                                        useTutorialStore.getState().start(tutorial.id);
                                        navigation.navigate("Main", { initialTab: tutorial.tab });
                                    }}
                                >
                                    <View style={styles.settingsActionIcon}>
                                        <Ionicons name={tutorial.icon} size={22} color={colors.text} />
                                    </View>
                                    <View style={styles.settingsActionCopy}>
                                        <Text style={styles.settingsActionTitle}>{tutorial.title}</Text>
                                        <Text style={styles.settingsActionSubtitle}>
                                            {tutorial.summary}
                                        </Text>
                                    </View>
                                    <Ionicons name="play-circle-outline" size={20} color={colors.textMuted} />
                                </TouchableOpacity>
                            )) : null}
                            {showReportIssueSetting ? (
                                <TouchableOpacity
                                    activeOpacity={0.84}
                                    accessibilityRole="button"
                                    accessibilityLabel="Report an issue"
                                    accessibilityHint="Opens your email app with a message to Aurax Fit support."
                                    style={styles.settingsAction}
                                    onPress={() => void handleReportIssue()}
                                >
                                    <View style={styles.settingsActionIcon}>
                                        <Ionicons name="bug-outline" size={22} color={colors.text} />
                                    </View>
                                    <View style={styles.settingsActionCopy}>
                                        <Text style={styles.settingsActionTitle}>Report an issue</Text>
                                        <Text style={styles.settingsActionSubtitle}>
                                            Email us what went wrong
                                        </Text>
                                    </View>
                                    <Ionicons name="mail-outline" size={18} color={colors.textSecondary} />
                                </TouchableOpacity>
                            ) : null}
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
