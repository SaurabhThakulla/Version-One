import React from "react";
import {
    Pressable,
    Text,
    View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";

import { styles } from "../styling/Page/BottomNavbarStyles";
import { MainTabKey } from "../types/types";
import { colors } from "../styling/theme";
import TutorialTarget from "./tutorial/TutorialTarget";
import type { NavTargetId } from "./tutorial/tutorials";

// Tabs a tutorial sends the user to. The rest are never pointed at.
const TAB_TUTORIAL_TARGETS: Partial<Record<MainTabKey, NavTargetId>> = {
    Workout: "nav.workout",
    Meal: "nav.meal",
};

type BottomNavbarProps = {
    activeTab: MainTabKey;
    onTabPress: (tab: MainTabKey) => void;
    onCenterPress: () => void;
    /**
     * Tabs showing an unread dot, mapped to what a screen reader should
     * announce for it. The caller owns the meaning, e.g. Aura waiting to be
     * collected on Home.
     */
    badges?: Partial<Record<MainTabKey, string>>;
};

type TabNavItem = {
    type: "tab";
    key: MainTabKey;
    label: string;
    renderIcon: (active: boolean) => React.ReactNode;
};

type CenterNavItem = {
    type: "center";
    label: string;
    renderIcon: () => React.ReactNode;
};

type NavItem = TabNavItem | CenterNavItem;

export const BOTTOM_NAV_TAB_ORDER: MainTabKey[] = [
    "Home",
    "Workout",
    "Meal",
    "Profile",
];

const navItems: NavItem[] = [
    {
        type: "tab",
        key: "Home",
        label: "Home",
        renderIcon: (active) => (
            <Ionicons
                name={active ? "home" : "home-outline"}
                size={22}
                color={active ? colors.accent : colors.inactive}
            />
        ),
    },
    {
        type: "tab",
        key: "Workout",
        label: "Workout",
        // A flexed arm, filled when selected like the Meal apple beside it.
        renderIcon: (active) => (
            <MaterialCommunityIcons
                name={active ? "arm-flex" : "arm-flex-outline"}
                size={24}
                color={active ? colors.accent : colors.inactive}
            />
        ),
    },
    {
        type: "center",
        label: "Add",
        renderIcon: () => (
            <Ionicons
                name="add"
                size={32}
                color="#FFFFFF"
            />
        ),
    },
    {
        type: "tab",
        key: "Meal",
        label: "Meal",
        renderIcon: (active) => (
            <MaterialCommunityIcons
                name={active ? "food-apple" : "food-apple-outline"}
                size={24}
                color={active ? colors.accent : colors.inactive}
            />
        ),
    },
    {
        type: "tab",
        key: "Profile",
        label: "Profile",
        renderIcon: (active) => (
            <Ionicons
                name={active ? "person-circle" : "person-circle-outline"}
                size={24}
                color={active ? colors.accent : colors.inactive}
            />
        ),
    },
];

export default function BottomNavbar({
    activeTab,
    onTabPress,
    onCenterPress,
    badges = {},
}: BottomNavbarProps) {
    const insets = useSafeAreaInsets();

    return (
        <View
            pointerEvents="box-none"
            style={[
                styles.wrapper,
                { paddingBottom: Math.max(insets.bottom, 12) },
            ]}
        >
            <View style={styles.row}>
                {navItems.map((item) => {
                    if (item.type === "center") {
                        return (
                            <Pressable
                                key={item.label}
                                accessibilityLabel="Add new item"
                                accessibilityRole="button"
                                hitSlop={8}
                                style={({ pressed }) => [
                                    styles.centerSlot,
                                    pressed && styles.pressedItem,
                                ]}
                                onPress={onCenterPress}
                            >
                                <View style={styles.centerGlow} />
                                {/* Around the raised button rather than the
                                    slot, so the spotlight covers all of it. */}
                                <TutorialTarget id="nav.quickActions" style={styles.centerTarget}>
                                    <View style={styles.centerButton}>
                                        {item.renderIcon()}
                                    </View>
                                </TutorialTarget>
                            </Pressable>
                        );
                    }

                    const isActive = activeTab === item.key;
                    const badge = badges[item.key];
                    const tutorialTarget = TAB_TUTORIAL_TARGETS[item.key];
                    const tabContent = (
                        <>
                            <View style={isActive ? styles.activeIconWrap : styles.iconWrap}>
                                {item.renderIcon(isActive)}
                                {badge ? <View style={styles.badgeDot} /> : null}
                            </View>

                            <Text
                                style={isActive ? styles.activeText : styles.inactiveText}
                                numberOfLines={1}
                                adjustsFontSizeToFit
                                minimumFontScale={0.7}
                                ellipsizeMode="tail"
                            >
                                {item.label}
                            </Text>
                        </>
                    );

                    return (
                        <Pressable
                            key={item.key}
                            accessibilityLabel={
                                badge ? `${item.label}, ${badge}` : item.label
                            }
                            accessibilityRole="tab"
                            accessibilityState={{ selected: isActive }}
                            hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
                            style={({ pressed }) => [
                                styles.navItem,
                                isActive && styles.activeNavItem,
                                pressed && styles.pressedItem,
                            ]}
                            onPress={() => onTabPress(item.key)}
                        >
                            {tutorialTarget ? (
                                <TutorialTarget id={tutorialTarget} style={styles.tabTarget}>
                                    {tabContent}
                                </TutorialTarget>
                            ) : (
                                tabContent
                            )}
                        </Pressable>
                    );
                })}
            </View>
        </View>
    );
}
