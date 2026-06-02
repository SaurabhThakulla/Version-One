import React, { useState } from "react";
import {
    Text,
    TouchableOpacity,
    useWindowDimensions,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";

import SmoothScrollView from "../../components/ui/SmoothScrollView";
import TopToast from "../../components/TopToast";
import { styles } from "../../styling/Page/shopStyles";

type IoniconName = React.ComponentProps<typeof Ionicons>["name"];

type MembershipPlan = {
    title: string;
    price: string;
    duration: string;
    benefits: string[];
    popular?: boolean;
};

type BannerItem = {
    id: string;
    title: string;
    subtitle: string;
    price: number;
    color: string;
};

const membershipPlans: MembershipPlan[] = [
    {
        title: "Weekly Membership",
        price: "₹39",
        duration: "7 days",
        benefits: [
            "Remove all ads",
            "Premium workout plans",
            "Advanced body analytics",
            "Priority support",
            "Full Web analytics",
            "Verification tag",
            "Weekly and monthly and yearly tracking on all activities"
        ],
    },
    {
        title: "Monthly Membership",
        price: "₹139",
        duration: "30 days",
        popular: true,
        benefits: [
            "All weekly benefits",
            "AI personalized insights",
            "Exclusive challenges",
            "Premium banners",
            "Early access to new features",
            "Full Web analytics",
            "Verification tag",
            "Weekly and monthly and yearly tracking on all activities"
        ],
    },
    {
        title: "Yearly Membership",
        price: "₹999",
        duration: "12 months",
        popular: true,
        benefits: [
            "All weekly benefits",
            "AI personalized insights",
            "Exclusive challenges",
            "Premium banners",
            "Early access to new features",
            "Full Web analytics",
            "Verification tag",
            "Weekly and monthly and yearly tracking on all activities "
        ],
    },
];

const bannerItems: BannerItem[] = [
    {
        id: "elite",
        title: "Cherry Blossom",
        subtitle: "Show your elite mindset",
        price: 500,
        color: "#C8FF63",
    },
    {
        id: "streak",
        title: "Vintage Town",
        subtitle: "Show your consistency",
        price: 400,
        color: "#FFB86B",
    },
    {
        id: "focus",
        title: "Focus Banner",
        subtitle: "Stay focused, stay strong",
        price: 450,
        color: "#8FD7FF",
    },
    {
        id: "weekly-pass",
        title: "Weekly Pass",
        subtitle: "Stay focused, stay strong",
        price: 900,
        color: "#8FDF",
    },
];

const premiumBenefits: { icon: IoniconName; label: string }[] = [
    { icon: "ban-outline", label: "Ad-free" },
    { icon: "analytics-outline", label: "Analytics" },
    { icon: "calendar-outline", label: "Challenges" },
    { icon: "headset-outline", label: "Support" },
    { icon: "gift-outline", label: "More perks" },
];

const formatCoins = (coins: number) => coins.toLocaleString();

function CoinIcon({ size = 24 }: { size?: number }) {
    return (
        <View style={[styles.coinIcon, { width: size, height: size, borderRadius: size / 2 }]}>
            <Text style={[styles.coinIconText, { fontSize: Math.max(10, size * 0.45) }]}>C</Text>
        </View>
    );
}

function PlanCard({
    plan,
    fullWidth,
    onChoose,
}: {
    plan: MembershipPlan;
    fullWidth: boolean;
    onChoose: () => void;
}) {
    return (
        <View style={[styles.planCard, fullWidth && styles.planCardFull]}>
            {plan.popular ? (
                <View style={styles.popularBadge}>
                    <Text style={styles.popularBadgeText}>Popular</Text>
                </View>
            ) : null}

            <Text style={styles.planTitle}>{plan.title}</Text>
            <View style={styles.priceRow}>
                <Text style={styles.planPrice}>{plan.price}</Text>
                <View style={styles.durationPill}>
                    <Text style={styles.durationText}>{plan.duration}</Text>
                </View>
            </View>

            <View style={styles.planDivider} />

            <View style={styles.benefitList}>
                {plan.benefits.map((benefit) => (
                    <View key={benefit} style={styles.benefitRow}>
                        <Ionicons name="checkmark" size={16} color="#C8FF63" />
                        <Text style={styles.benefitText}>{benefit}</Text>
                    </View>
                ))}
            </View>

            <TouchableOpacity activeOpacity={0.86} style={styles.chooseButton} onPress={onChoose}>
                <Text style={styles.chooseButtonText}>
                    Choose {plan.title.replace(" Membership", "")}
                </Text>
            </TouchableOpacity>
        </View>
    );
}

export default function ShopScreen() {
    const { width } = useWindowDimensions();
    const [coins, setCoins] = useState(1240);
    const [adsWatched, setAdsWatched] = useState(5);
    const [toastMsg, setToastMsg] = useState<string | null>(null);
    const compactPlans = width < 680;

    const handleWatchAd = () => {
        if (adsWatched >= 10) {
            setToastMsg("Daily ad reward limit reached.");
            return;
        }

        setAdsWatched((current) => current + 1);
        setCoins((current) => current + 50);
        setToastMsg("You earned 50 coins.");
    };

    const handleChoosePlan = (plan: MembershipPlan) => {
        setToastMsg(`${plan.title} selected.`);
    };

    const handleBuyBanner = (banner: BannerItem) => {
        if (coins < banner.price) {
            setToastMsg("You do not have enough coins for this banner.");
            return;
        }

        setCoins((current) => current - banner.price);
        setToastMsg(`${banner.title} unlocked.`);
    };

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.glowTop} />
            <View style={styles.glowLeft} />
            <View style={styles.glowRight} />
            <TopToast message={toastMsg} onHide={() => setToastMsg(null)} />

            <SmoothScrollView contentContainerStyle={styles.scrollContent}>
                <View style={styles.header}>
                    <View style={styles.headerCopy}>
                        <Text style={styles.eyebrow}>Aura Rewards</Text>
                        <Text style={styles.title}>Shop</Text>
                        <Text style={styles.subtitle}>
                            Earn coins, unlock premium features, and grow your best self.
                        </Text>
                    </View>

                    <View style={styles.balanceCard}>
                        <CoinIcon size={34} />
                        <View>
                            <Text style={styles.balanceLabel}>Balance</Text>
                            <Text style={styles.balanceValue}>{formatCoins(coins)}</Text>
                        </View>
                    </View>
                </View>

                <LinearGradient
                    colors={["#17263F", "#101C35", "#0B1426"]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.adCard}
                >
                    <View style={styles.adIconWrap}>
                        <Ionicons name="play" size={30} color="#C8FF63" />
                    </View>

                    <View style={styles.adCopy}>
                        <Text style={styles.adTitle}>Watch Ads</Text>
                        <Text style={styles.adSubtitle}>
                            Watch short ads and earn coins instantly.
                        </Text>
                        <Text style={styles.adMeta}>{adsWatched} / 10 ads watched today</Text>
                    </View>

                    <TouchableOpacity activeOpacity={0.86} style={styles.adButton} onPress={handleWatchAd}>
                        <Text style={styles.adButtonText}>Watch Ad</Text>
                    </TouchableOpacity>
                </LinearGradient>

                <View style={styles.sectionHeader}>
                    <Text style={styles.sectionTitle}>Membership</Text>
                    <Text style={styles.sectionSubtitle}>
                        Unlock premium features and maximize your progress.
                    </Text>
                </View>

                <View style={styles.planGrid}>
                    {membershipPlans.map((plan) => (
                        <PlanCard
                            key={plan.title}
                            plan={plan}
                            fullWidth={compactPlans}
                            onChoose={() => handleChoosePlan(plan)}
                        />
                    ))}
                </View>

                <View style={styles.sectionHeadingRow}>
                    <Text style={styles.sectionTitle}>Premium Banners</Text>
                    <Text style={styles.viewAllText}>View all</Text>
                </View>

                <View style={styles.bannerList}>
                    {bannerItems.map((banner) => (
                        <View key={banner.id} style={styles.bannerCard}>
                            <View style={[styles.bannerPreview, { borderColor: `${banner.color}66` }]}>
                                <Ionicons name="ribbon-outline" size={24} color={banner.color} />
                            </View>
                            <View style={styles.bannerCopy}>
                                <Text style={styles.bannerTitle}>{banner.title}</Text>
                                <Text style={styles.bannerSubtitle}>{banner.subtitle}</Text>
                            </View>
                            <TouchableOpacity
                                activeOpacity={0.86}
                                style={styles.coinButton}
                                onPress={() => handleBuyBanner(banner)}
                            >
                                <CoinIcon size={18} />
                                <Text style={styles.coinButtonText}>{banner.price}</Text>
                            </TouchableOpacity>
                        </View>
                    ))}
                </View>

                <Text style={[styles.sectionTitle, styles.premiumTitle]}>Why Go Premium?</Text>
                <View style={styles.premiumBenefits}>
                    {premiumBenefits.map((benefit) => (
                        <View key={benefit.label} style={styles.premiumBenefit}>
                            <View style={styles.premiumBenefitIcon}>
                                <Ionicons name={benefit.icon} size={21} color="#C8FF63" />
                            </View>
                            <Text style={styles.premiumBenefitText}>{benefit.label}</Text>
                        </View>
                    ))}
                </View>
            </SmoothScrollView>
        </SafeAreaView>
    );
}
