import React from "react";
import {
    View,
    Text,
    TouchableOpacity,
} from "react-native";
import { useNavigation } from "@react-navigation/native";
import SmoothScrollView from "../components/ui/SmoothScrollView";
import { SafeAreaView } from "react-native-safe-area-context";
import { styles } from "../styling/Page/profileStyles";
import TopNavbar from "../components/TopNavbar";
import { useAuthStore } from "../store/authStore";
import { createLevelStyles, getLevelAnimation } from "../styling/users_pugs/banner";

export default function ProfileScreen() {
    const navigation = useNavigation();
    const userLevel = 3;
    const clearToken = useAuthStore((state) => state.clearToken);
    const levelStyles = createLevelStyles(userLevel);
    const anim = getLevelAnimation(userLevel);
    const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    const values = [3, 7, 5, 9, 4, 8, 6]
    const max = Math.max(...values);

    const handleLogout = async () => {
        await clearToken();
        navigation.reset({
            index: 0,
            routes: [{ name: "Login" as const }],
        });
    };
 
    return (
        <SafeAreaView style={styles.container}>
            <SmoothScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.scrollContainer}
            >
              <TopNavbar/>
                {/* HERO CARD */}
                <View style={[styles.heroCard, levelStyles.levelHeroCard]}>
                    <View style={[styles.heroShine, levelStyles.levelHeroShine]} />
                    <View style={styles.heroGlow} />
                    <Text style={styles.eyebrow}>
                        Member Profile
                    </Text>
                    <TouchableOpacity
                        style={styles.logoutBtn}
                        onPress={handleLogout}
                    >
                        <Text style={styles.logoutText}>
                            Log out
                        </Text>
                    </TouchableOpacity>
                    <View style={styles.profileRow}>
                        <View style={[styles.avatar, levelStyles.levelAvatarBorder]}>
                            <Text style={styles.avatarText}>
                                AK
                            </Text>
                        </View>
                        <View style={styles.profileInfo}>
                            <Text style={styles.profileName}>
                                Alex Kim
                            </Text>
                            <View style={styles.badges}>
                                <View style={[styles.badge, levelStyles.levelBadgeDot]}>
                                    <Text style={[styles.badgeText, levelStyles.levelBadgeText]}>
                                        Level 7
                                    </Text>
                                </View>
                                <View style={styles.badge}>
                                    <Text style={styles.badgeText}>
                                         5 day streak
                                    </Text>
                                </View>
                            </View>
                            <Text style={styles.tasksDone}>
                                2 tasks done today
                            </Text>
                        </View>
                    </View>
                    <View style={styles.xpWrap}>
                        <View style={styles.xpLabel}>
                            <Text style={styles.xpText}>
                                XP Progress
                            </Text>
                            <Text style={styles.xpValue}>
                                620 / 1000 XP
                            </Text>
                        </View>
                        <View style={styles.xpTrack}>
                            <View style={styles.xpFill} />
                        </View>
                    </View>
                </View>
                {/* MINI GRID */}
                <View style={styles.miniGrid}>
                    <View style={styles.miniCard}>
                        <Text style={styles.cardLabel}>
                            Monthly Goal
                        </Text>
                        <Text style={styles.cardValue}>
                            70%
                        </Text>
                        <View style={styles.miniTrack}>
                            <View style={styles.miniFill} />
                        </View>
                        <Text style={styles.subText}>
                            on track
                        </Text>
                    </View>
                    <View style={styles.miniCard}>
                        <Text style={styles.cardLabel}>
                            Active Categories
                        </Text>
                        <Text style={styles.cardValue}>
                            4
                        </Text>
                        <Text style={styles.subText}>
                            areas with planned tasks
                        </Text>
                    </View>
                </View>
                {/* CHART */}
                <View style={styles.chartCard}>
                    <View style={styles.chartHeader}>
                        <Text style={styles.chartTitle}>
                            Weekly Activity
                        </Text>
                        <Text style={styles.chartSub}>
                            Last 7 days
                        </Text>
                    </View>
                    <View style={styles.bars}>
                        {days.map(function (day, index) {
                            const value = values[index];
                            const percentage =
                                (value / max) * 100;
                            const isToday = index === 6;
                            return (
                                <View
                                    key={index}
                                    style={styles.barWrap}
                                >
                                    <Text
                                        style={[
                                            styles.barValue,
                                            isToday &&
                                            styles.activeBarText,
                                        ]}
                                    >
                                        {value}
                                    </Text>
                                    <View style={styles.barTrack}>
                                        <View
                                            style={[
                                                styles.barFill,
                                                {
                                                    height:
                                                        `${percentage}%`,
                                                },
                                                isToday &&
                                                styles.activeBarFill,
                                            ]}
                                        />
                                    </View>
                                    <Text
                                        style={[
                                            styles.barDay,
                                            isToday &&
                                            styles.activeBarText,
                                        ]}
                                    >
                                        {day}
                                    </Text>
                                </View>
                            );
                        })}
                    </View>
                </View>
                {/* POSTS */}
                <View style={styles.postsCard}>
                    <View style={styles.postsHeader}>
                        <Text style={styles.postsTitle}>
                            My Posts
                        </Text>
                        <Text style={styles.postsCount}>
                            2 posts
                        </Text>
                    </View>
                    <View style={styles.postItem}>
                        <View style={styles.postTopRow}>
                            <View style={styles.postTag}>
                                <Text style={styles.postTagText}>
                                    Workout
                                </Text>
                            </View>
                            <Text style={styles.postTime}>
                                2h ago
                            </Text>
                        </View>
                        <Text style={styles.postTitle}>
                            How do I increase bench press
                            strength fast?
                        </Text>
                        <View style={styles.postMeta}>
                            <Text style={styles.votes}>
                                ▲ 128
                            </Text>
                            <Text style={styles.metaText}>
                                💬 42 comments
                            </Text>
                        </View>
                    </View>
                    <View style={styles.postItem}>
                        <View style={styles.postTopRow}>
                            <View
                                style={[
                                    styles.postTag,
                                    styles.dietTag,
                                ]}
                            >
                                <Text
                                    style={[
                                        styles.postTagText,
                                        styles.dietTagText,
                                    ]}
                                >
                                    Diet
                                </Text>
                            </View>

                            <Text style={styles.postTime}>
                                5h ago
                            </Text>
                        </View>
                        <Text style={styles.postTitle}>
                            Best cheap protein foods for
                            students?
                        </Text>
                        <View style={styles.postMeta}>
                            <Text style={styles.votes}>
                                ▲ 94
                            </Text>
                            <Text style={styles.metaText}>
                                💬 38 comments
                            </Text>
                        </View>
                    </View>
                </View>
            </SmoothScrollView>
        </SafeAreaView>
    );
}