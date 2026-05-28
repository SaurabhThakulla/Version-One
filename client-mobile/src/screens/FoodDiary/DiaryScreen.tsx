// DiaryScreen.tsx

import React from "react";
import {
    View,
    Text,
    SafeAreaView,
    StatusBar,
    ScrollView,
    TouchableOpacity,
    Image,
    ImageSourcePropType,
} from "react-native";
import { useNavigation } from "@react-navigation/native";

import styles from "../../styling/fooddiary/DiaryScreen.css";

import {
    ArrowLeft,
    ChevronLeft,
    ChevronRight,
    CalendarDays,
    MoreVertical,
    PieChart,
    Flame,
    Leaf,
    Droplets,
    Heart,
    Plus,
    LayoutGrid,
    BarChart3,
} from "lucide-react-native";

interface FoodItem {
    image: string;
    name: string;
    subtitle: string;
    kcal: string;
}

const breakfastFoods: FoodItem[] = [
    {
        image:
            "https://images.unsplash.com/photo-1510693206972-df098062cb71?q=80&w=500",
        name: "Eggs, boiled",
        subtitle: "3.0 medium",
        kcal: "189",
    },
    {
        image:
            "https://images.unsplash.com/photo-1601050690597-df0568f70950?q=80&w=500",
        name: "Fulka/Roti With Ghee",
        subtitle: "Home Made, 3.0 Roti",
        kcal: "363",
    },
    {
        image:
            "https://images.unsplash.com/photo-1631452180519-c014fe946bc7?q=80&w=500",
        name: "Palak Paneer",
        subtitle: "100.0 gram(s)",
        kcal: "183",
    },
];

const DiaryScreen: React.FC = () => {
    const navigation = useNavigation();

    return (
        <SafeAreaView style={styles.container}>
            <StatusBar
                barStyle="light-content"
                backgroundColor="#020617"
            />

            <ScrollView
                showsVerticalScrollIndicator={false}
            >
                {/* HEADER */}
                <View style={styles.header}>
                    <TouchableOpacity
                        style={styles.backBtn}
                        onPress={() => navigation.goBack()}
                    >
                        <ArrowLeft color="#fff" size={24} />
                    </TouchableOpacity>

                    <Text style={styles.title}>Diary</Text>

                    <View style={styles.headerRight}>
                        <View style={styles.streakBox}>
                            <Text style={styles.streakIcon}>⚡</Text>

                            <Text style={styles.streakText}>11</Text>
                        </View>

                        <PieChart
                            color="#bfc7d5"
                            size={24}
                            strokeWidth={2}
                        />

                        <MoreVertical
                            color="#bfc7d5"
                            size={24}
                        />
                    </View>
                </View>

                {/* DATE SELECTOR */}
                <View style={styles.dateSelector}>
                    <TouchableOpacity style={styles.dateArrow}>
                        <ChevronLeft color="#fff" size={24} />
                    </TouchableOpacity>

                    <View style={styles.todayBox}>
                        <Text style={styles.todayText}>Today</Text>

                        <CalendarDays color="#fff" size={20} />
                    </View>

                    <TouchableOpacity style={styles.dateArrow}>
                        <ChevronRight color="#fff" size={24} />
                    </TouchableOpacity>
                </View>

                {/* PREMIUM CARD */}
                <View style={styles.premiumCard}>
                    <View>
                        <Text style={styles.premiumSmall}>
                            Unlock your best self.
                        </Text>

                        <Text style={styles.premiumTitle}>
                            Go Premium
                        </Text>

                        <Text style={styles.premiumDesc}>
                            No ads. More insights. Faster results.
                        </Text>
                    </View>

                    <View style={styles.crownSection}>
                        <Text style={styles.crown}>👑</Text>

                        <TouchableOpacity style={styles.premiumBtn}>
                            <Text style={styles.premiumBtnText}>
                                Go Premium
                            </Text>
                        </TouchableOpacity>
                    </View>
                </View>

                {/* CALORIE CARD */}
                <View style={styles.calorieCard}>
                    <Text style={styles.calorieHeading}>
                        CALORIES REMAINING
                    </Text>

                    <View style={styles.calorieTop}>
                        <View>
                            <Text style={styles.calorieBig}>
                                2,265
                            </Text>

                            <Text style={styles.goalText}>
                                of 3,000 kcal goal
                            </Text>
                        </View>

                        <View style={styles.circleWrap}>
                            <View style={styles.circle}>
                                <Text style={styles.circleText}>
                                    24%
                                </Text>
                            </View>
                        </View>
                    </View>

                    <View style={styles.progressLabels}>
                        <Text style={styles.progressText}>0</Text>

                        <Text style={styles.progressText}>
                            735 consumed
                        </Text>

                        <Text style={styles.progressText}>
                            3,000
                        </Text>
                    </View>

                    <View style={styles.progressBg}>
                        <View style={styles.progressFill} />
                    </View>
                </View>

                {/* MACROS */}
                <View style={styles.macrosCard}>
                    <View style={styles.macroRow}>
                        {/* CONSUMED */}
                        <View style={styles.macroItem}>
                            <Flame
                                color="#ff7b2f"
                                size={28}
                                fill="#ff7b2f"
                            />

                            <View>
                                <Text style={styles.macroValue}>
                                    735
                                </Text>

                                <Text style={styles.macroLabel}>
                                    kcal
                                </Text>

                                <Text style={styles.macroSub}>
                                    Consumed
                                </Text>
                            </View>
                        </View>

                        <View style={styles.verticalLine} />

                        {/* PROTEIN */}
                        <View style={styles.macroItem}>
                            <Leaf color="#73ff5c" size={28} />

                            <View>
                                <Text style={styles.macroValue}>
                                    54g
                                </Text>

                                <Text style={styles.macroSub}>
                                    Protein
                                </Text>

                                <Text style={styles.macroPercent}>
                                    30%
                                </Text>
                            </View>
                        </View>

                        <View style={styles.verticalLine} />

                        {/* CARBS */}
                        <View style={styles.macroItem}>
                            <Droplets
                                color="#ffd233"
                                size={28}
                                fill="#ffd233"
                            />

                            <View>
                                <Text style={styles.macroValue}>
                                    62g
                                </Text>

                                <Text style={styles.macroSub}>
                                    Carbs
                                </Text>

                                <Text style={styles.macroPercent}>
                                    34%
                                </Text>
                            </View>
                        </View>

                        <View style={styles.verticalLine} />

                        {/* FATS */}
                        <View style={styles.macroItem}>
                            <Heart
                                color="#e16eff"
                                size={28}
                                fill="#e16eff"
                            />

                            <View>
                                <Text style={styles.macroValue}>
                                    24g
                                </Text>

                                <Text style={styles.macroSub}>
                                    Fats
                                </Text>

                                <Text style={styles.macroPercent}>
                                    36%
                                </Text>
                            </View>
                        </View>
                    </View>

                    {/* MACRO BAR */}
                    <View style={styles.macroBar}>
                        <View style={styles.bluePart} />
                        <View style={styles.yellowPart} />
                        <View style={styles.purplePart} />
                    </View>
                </View>

                {/* BREAKFAST */}
                <View style={styles.mealCard}>
                    <View style={styles.mealHeader}>
                        <View style={styles.mealTitleRow}>
                            <Text style={styles.mealEmoji}>☀️</Text>

                            <Text style={styles.mealTitle}>
                                Breakfast
                            </Text>
                        </View>

                        <Text style={styles.mealKcal}>
                            735{" "}
                            <Text style={styles.kcalSmall}>
                                kcal
                            </Text>
                        </Text>
                    </View>

                    {breakfastFoods.map(
                        (food: FoodItem, index: number) => (
                            <View
                                key={index}
                                style={styles.foodRow}
                            >
                                <View style={styles.foodLeft}>
                                    <Image
                                        source={{
                                            uri: food.image,
                                        }}
                                        style={styles.foodImage}
                                    />

                                    <View>
                                        <Text style={styles.foodName}>
                                            {food.name}
                                        </Text>

                                        <Text
                                            style={styles.foodSubtitle}
                                        >
                                            {food.subtitle}
                                        </Text>
                                    </View>
                                </View>

                                <View style={styles.foodRight}>
                                    <Text style={styles.foodKcal}>
                                        {food.kcal}
                                    </Text>

                                    <Text
                                        style={styles.foodKcalText}
                                    >
                                        kcal
                                    </Text>
                                </View>
                            </View>
                        )
                    )}

                    <TouchableOpacity
                        style={styles.addFoodBtn}
                    >
                        <Plus
                            color="#3b82f6"
                            size={22}
                        />

                        <Text style={styles.addFoodText}>
                            Add Food
                        </Text>
                    </TouchableOpacity>
                </View>

                {/* LUNCH */}
                <View style={styles.mealCard}>
                    <View style={styles.mealHeader}>
                        <View style={styles.mealTitleRow}>
                            <Text style={styles.mealEmoji}>☀️</Text>

                            <Text style={styles.mealTitle}>
                                Lunch
                            </Text>
                        </View>

                        <Text style={styles.mealKcal}>
                            0{" "}
                            <Text style={styles.kcalSmall}>
                                kcal
                            </Text>
                        </Text>
                    </View>

                    <TouchableOpacity
                        style={styles.addFoodBtn}
                    >
                        <Plus
                            color="#3b82f6"
                            size={22}
                        />

                        <Text style={styles.addFoodText}>
                            Add Food
                        </Text>
                    </TouchableOpacity>
                </View>
            </ScrollView>

            {/* BOTTOM NAV */}
            <View style={styles.bottomNav}>
                <TouchableOpacity style={styles.navItem}>
                    <LayoutGrid
                        color="#8f9ab2"
                        size={24}
                    />

                    <Text style={styles.navText}>
                        Dashboard
                    </Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.navItem}>
                    <Text style={styles.activeIcon}>📘</Text>

                    <Text style={styles.activeNavText}>
                        Diary
                    </Text>

                    <View style={styles.activeLine} />
                </TouchableOpacity>

                <TouchableOpacity style={styles.plusBtn}>
                    <Plus color="#fff" size={34} />
                </TouchableOpacity>

                <TouchableOpacity style={styles.navItem}>
                    <BarChart3
                        color="#8f9ab2"
                        size={24}
                    />

                    <Text style={styles.navText}>
                        Progress
                    </Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.navItem}>
                    <MoreVertical
                        color="#8f9ab2"
                        size={24}
                    />

                    <Text style={styles.navText}>
                        More
                    </Text>
                </TouchableOpacity>
            </View>
        </SafeAreaView>
    );
};

export default DiaryScreen;