import React, { useEffect, useState } from "react";
import { View, Text, ImageBackground, ActivityIndicator } from "react-native";
import Svg, { Circle, Line, Polygon, Text as SvgText } from "react-native-svg";
import SmoothScrollView from "../../components/ui/SmoothScrollView";
import { SafeAreaView } from "react-native-safe-area-context";
import { styles } from "../../styling/Page/profileStyles";
import TopNavbar from "../../components/TopNavbar";
import { useAuthStore } from "../../store/authStore";
import { createLevelStyles, getLevelBanner, normalizeLevel } from "../../styling/users_pugs/banner";
import { getProfile, Profile } from "../../api/profile";

type ProfileMetric = {
    label: string;
    value: number;
};

type DetailChartCardProps = {
    title: string;
    subtitle: string;
    tint: string;
    fill: string;
    metrics: ProfileMetric[];
};

const clampPercent = (value: number) => Math.max(0, Math.min(100, value));

function getChartPoint(index: number, total: number, radius: number, center: number) {
    const angle = -Math.PI / 2 + (index * 2 * Math.PI) / total;

    return {
        x: center + radius * Math.cos(angle),
        y: center + radius * Math.sin(angle),
    };
}

function DetailChartCard({ title, subtitle, tint, fill, metrics }: DetailChartCardProps) {
    const size = 210;
    const center = size / 2;
    const radius = 58;
    const labelRadius = 84;
    const total = metrics.length;
    const shapePoints = metrics
        .map((metric, index) => {
            const point = getChartPoint(index, total, radius * (clampPercent(metric.value) / 100), center);
            return `${point.x},${point.y}`;
        })
        .join(" ");

    return (
        <View style={styles.detailCard}>
            <View style={styles.detailHeader}>
                <View>
                    <Text style={styles.detailTitle}>{title}</Text>
                    <Text style={styles.detailSubtitle}>{subtitle}</Text>
                </View>
                <View style={[styles.detailBadge, { borderColor: tint }]}>
                    <Text style={[styles.detailBadgeText, { color: tint }]}>Live</Text>
                </View>
            </View>

            <View style={styles.detailChartWrap}>
                <Svg width={size} height={size}>
                    <Circle cx={center} cy={center} r={78} stroke="rgba(255,255,255,0.08)" strokeWidth={1} fill="rgba(255,255,255,0.02)" />
                    {[0.35, 0.68, 1].map((scale) => {
                        const points = metrics
                            .map((_, index) => {
                                const point = getChartPoint(index, total, radius * scale, center);
                                return `${point.x},${point.y}`;
                            })
                            .join(" ");

                        return (
                            <Polygon
                                key={scale}
                                points={points}
                                fill="transparent"
                                stroke="rgba(255,255,255,0.08)"
                                strokeWidth={1}
                            />
                        );
                    })}
                    {metrics.map((metric, index) => {
                        const edge = getChartPoint(index, total, radius, center);
                        const label = getChartPoint(index, total, labelRadius, center);
                        const anchor = label.x < center - 8 ? "end" : label.x > center + 8 ? "start" : "middle";

                        return (
                            <React.Fragment key={metric.label}>
                                <Line x1={center} y1={center} x2={edge.x} y2={edge.y} stroke="rgba(255,255,255,0.10)" strokeWidth={1} />
                                <SvgText
                                    x={label.x}
                                    y={label.y + 4}
                                    fill="#AEB8D0"
                                    fontSize="10"
                                    fontWeight="700"
                                    textAnchor={anchor}
                                >
                                    {metric.label}
                                </SvgText>
                            </React.Fragment>
                        );
                    })}
                    <Polygon points={shapePoints} fill={fill} stroke={tint} strokeWidth={2} />
                    <Circle cx={center} cy={center} r={4} fill={tint} />
                </Svg>
            </View>

            <View style={styles.metricGrid}>
                {metrics.map((metric) => (
                    <View key={metric.label} style={styles.metricPill}>
                        <Text style={styles.metricLabel}>{metric.label}</Text>
                        <Text style={[styles.metricValue, { color: tint }]}>{clampPercent(metric.value)}%</Text>
                    </View>
                ))}
            </View>
        </View>
    );
}

export default function ProfileScreen() {
    const token = useAuthStore((state) => state.token);
    const isHydrated = useAuthStore((state) => state.isHydrated);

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
    const weeklyTotal = values.reduce((sum, value) => sum + value, 0);
    const currentStreakDays = profile?.currentStreak ?? 0;
    const weeklyStreak = Math.floor(currentStreakDays / 7);
    const recoveryScore = Math.min(98, Math.max(42, 72 + Math.min(weeklyTotal, 10) * 2 - Math.min(currentStreakDays, 14)));

    const xpPercent = profile ? (profile.xp / profile.xpForNextLevel) * 100 : 0;
    const exerciseMetrics: ProfileMetric[] = [
        { label: "Shoulder", value: clampPercent(58 + Math.min(currentStreakDays, 12) * 2) },
        { label: "Legs", value: clampPercent(62 + weeklyTotal * 3) },
        { label: "Chest", value: clampPercent(54 + Math.round(xpPercent / 4)) },
        { label: "Core", value: clampPercent(66 + (profile?.tasksDoneToday ?? 0) * 5) },
    ];
    const dietMetrics: ProfileMetric[] = [
        { label: "Nutrition", value: clampPercent(64 + (profile?.tasksDoneToday ?? 0) * 4) },
        { label: "Carbs", value: clampPercent(68 + Math.min(weeklyTotal, 8) * 2) },
        { label: "Protein", value: clampPercent(58 + Math.round(xpPercent / 5)) },
        { label: "Fiber", value: clampPercent(52 + Math.min(currentStreakDays, 10) * 3) },
    ];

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
                                <Text style={styles.xpText}>Profile Progress</Text>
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
                        <Text style={styles.cardLabel}>Recovery Score</Text>
                        <Text style={styles.cardValue}>{recoveryScore}</Text>
                        <View style={styles.miniTrack}>
                            <View style={[styles.miniFill, { width: `${recoveryScore}%` as any }]} />
                        </View>
                        <Text style={styles.subText}>based on weekly activity</Text>
                    </View>
                    <View style={styles.miniCard}>
                        <Text style={styles.cardLabel}>Weekly Streak</Text>
                        <Text style={styles.cardValue}>{weeklyStreak}</Text>
                        <Text style={styles.subText}>complete weeks, not days</Text>
                    </View>
                </View>

                <DetailChartCard
                    title="Exercise Detail"
                    subtitle="Muscle focus balance"
                    tint="#C8FF4D"
                    fill="rgba(200,255,77,0.20)"
                    metrics={exerciseMetrics}
                />

                <DetailChartCard
                    title="Diet Detail"
                    subtitle="Nutrition balance"
                    tint="#79A8FF"
                    fill="rgba(121,168,255,0.20)"
                    metrics={dietMetrics}
                />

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
