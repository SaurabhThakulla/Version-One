import React, { useEffect, useState } from "react";
import { View, Text, TouchableOpacity, ImageBackground, ActivityIndicator } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import SmoothScrollView from "../../components/ui/SmoothScrollView";
import { SafeAreaView } from "react-native-safe-area-context";
import { styles } from "../../styling/Page/profileStyles";
import TopNavbar from "../../components/TopNavbar";
import { useAuthStore } from "../../store/authStore";
import { createLevelStyles, getLevelBanner, normalizeLevel } from "../../styling/users_pugs/banner";
import { RootStackParamList } from "../../types/types";
import { getProfile, Profile } from "../../api/profile";

export default function ProfileScreen() {
    type NavigationProp = NativeStackNavigationProp<RootStackParamList>;
    const navigation = useNavigation<NavigationProp>();
    const token = useAuthStore((state) => state.token);
    const isHydrated = useAuthStore((state) => state.isHydrated);
    const clearToken = useAuthStore((state) => state.clearToken);

    const [profile, setProfile] = useState<Profile | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!isHydrated) return;

        const fetchProfile = async () => {
            if (!token) {
                setLoading(false);
                return;
            }

            try {
                const response = await getProfile(token);
                if (response.success) setProfile(response.profile);
            } catch (error) {
                console.error("Failed to load profile:", error);
            } finally {
                setLoading(false);
            }
        };

        void fetchProfile();
    }, [isHydrated, token]);

    const handleLogout = async () => {
        await clearToken();
        navigation.reset({ index: 0, routes: [{ name: "Login" as const }] });
    };

    if (loading) {
        return (
            <SafeAreaView style={[styles.container, { alignItems: "center", justifyContent: "center" }]}>
                <ActivityIndicator color="#C8FF4D" />
            </SafeAreaView>
        );
    }

    const userLevel = normalizeLevel(profile?.level || 1);
    const levelStyles = createLevelStyles(userLevel);
    const profileName = profile?.username || "User";
    const avatarInitials = profileName.trim().split(/\s+/).slice(0, 2).map(p => p[0]?.toUpperCase() || "").join("") || "U";

    // Build weekly chart — fill missing days with 0
    const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    const activityMap: Record<string, number> = {};
    profile?.weeklyActivity.forEach(d => { activityMap[d.day] = Number(d.count); });
    const values = DAYS.map(d => activityMap[d] ?? 0);
    const max = Math.max(...values, 1);

    const xpPercent = profile ? (profile.xp / profile.xpForNextLevel) * 100 : 0;

    return (
        <SafeAreaView style={styles.container}>
            <SmoothScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContainer}>
                <TopNavbar />

                {/* HERO CARD */}
                <ImageBackground
                    source={getLevelBanner(userLevel)}
                    style={[styles.heroCard, levelStyles.levelHeroCard]}
                    imageStyle={{ borderRadius: 24 }}
                >
                    <View style={{ flex: 1 }}>
                        <View style={[styles.heroShine, levelStyles.levelHeroShine]} />
                        <View style={[styles.heroGlow, levelStyles.levelHeroGlow]} />
                        <Text style={styles.eyebrow}>Member Profile</Text>
                        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
                            <Text style={styles.logoutText}>Log out</Text>
                        </TouchableOpacity>
                        <View style={styles.profileRow}>
                            <View style={[styles.avatar, levelStyles.levelAvatarBorder]}>
                                <Text style={styles.avatarText}>{avatarInitials}</Text>
                            </View>
                            <View style={styles.profileInfo}>
                                <Text style={styles.profileName}>{profileName}</Text>
                                <View style={styles.badges}>
                                    <View style={[styles.badge, levelStyles.levelBadge]}>
                                        <Text style={[styles.badgeText, levelStyles.levelBadgeText]}>
                                            {`Level ${userLevel}`}
                                        </Text>
                                    </View>
                                    <View style={styles.badge}>
                                        <Text style={styles.badgeText}>
                                            {profile?.currentStreak ?? 0} day streak
                                        </Text>
                                    </View>
                                </View>
                                <Text style={styles.tasksDone}>
                                    {profile?.tasksDoneToday ?? 0} tasks done today
                                </Text>
                            </View>
                        </View>
                        <View style={styles.xpWrap}>
                            <View style={styles.xpLabel}>
                                <Text style={styles.xpText}>XP Progress</Text>
                                <Text style={styles.xpValue}>
                                    {profile?.xp ?? 0} / {profile?.xpForNextLevel ?? 100} XP
                                </Text>
                            </View>
                            <View style={styles.xpTrack}>
                                <View style={[styles.xpFill, { width: `${xpPercent}%` as any }]} />
                            </View>
                        </View>
                    </View>
                </ImageBackground>

                {/* MINI GRID */}
                <View style={styles.miniGrid}>
                    <View style={styles.miniCard}>
                        <Text style={styles.cardLabel}>XP to Next Level</Text>
                        <Text style={styles.cardValue}>{Math.round(xpPercent)}%</Text>
                        <View style={styles.miniTrack}>
                            <View style={[styles.miniFill, { width: `${xpPercent}%` as any }]} />
                        </View>
                        <Text style={styles.subText}>
                            {(profile?.xpForNextLevel ?? 100) - (profile?.xp ?? 0)} XP left
                        </Text>
                    </View>
                    <View style={styles.miniCard}>
                        <Text style={styles.cardLabel}>Longest Streak</Text>
                        <Text style={styles.cardValue}>{profile?.longestStreak ?? 0}</Text>
                        <Text style={styles.subText}>days personal best</Text>
                    </View>
                </View>

                {/* WEEKLY CHART */}
                <View style={styles.chartCard}>
                    <View style={styles.chartHeader}>
                        <Text style={styles.chartTitle}>Weekly Activity</Text>
                        <Text style={styles.chartSub}>Last 7 days</Text>
                    </View>
                    <View style={styles.bars}>
                        {DAYS.map((day, index) => {
                            const value = values[index];
                            const percentage = (value / max) * 100;
                            const isToday = index === 6;
                            return (
                                <View key={index} style={styles.barWrap}>
                                    <Text style={[styles.barValue, isToday && styles.activeBarText]}>{value}</Text>
                                    <View style={styles.barTrack}>
                                        <View style={[styles.barFill, { height: `${percentage}%` }, isToday && styles.activeBarFill]} />
                                    </View>
                                    <Text style={[styles.barDay, isToday && styles.activeBarText]}>{day}</Text>
                                </View>
                            );
                        })}
                    </View>
                </View>

                {/* USER POSTS */}
                <View style={styles.postsCard}>
                    <View style={styles.postsHeader}>
                        <Text style={styles.postsTitle}>My Posts</Text>
                        <Text style={styles.postsCount}>{profile?.posts.length ?? 0} posts</Text>
                    </View>
                    {profile?.posts.length === 0 && (
                        <Text style={{ color: "#7383A6", textAlign: "center", paddingVertical: 20 }}>
                            No posts yet
                        </Text>
                    )}
                    {profile?.posts.map(post => {
                        const hoursAgo = Math.floor((Date.now() - new Date(post.createdAt).getTime()) / 36e5);
                        const timeLabel = hoursAgo < 1 ? "just now" : `${hoursAgo}h ago`;
                        return (
                            <View key={post.id} style={styles.postItem}>
                                <View style={styles.postTopRow}>
                                    <View style={styles.postTag}>
                                        <Text style={styles.postTagText}>Post</Text>
                                    </View>
                                    <Text style={styles.postTime}>{timeLabel}</Text>
                                </View>
                                <Text style={styles.postTitle}>{post.title}</Text>
                                <View style={styles.postMeta}>
                                    <Text style={styles.votes}>▲ {post.votes}</Text>
                                </View>
                            </View>
                        );
                    })}
                </View>
            </SmoothScrollView>
        </SafeAreaView>
    );
}
