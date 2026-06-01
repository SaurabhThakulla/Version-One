import React from "react";
import {
    Pressable,
    Text,
    View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
    Ionicons,
    MaterialCommunityIcons,
} from "@expo/vector-icons";

import { styles } from "../styling/Page/BottomNavbarStyles";
import { MainTabKey } from "../types/types";

type BottomNavbarProps = {
    activeTab: MainTabKey;
    onTabPress: (tab: MainTabKey) => void;
    onCenterPress: () => void;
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

const navItems: NavItem[] = [
    {
        type: "tab",
        key: "Home",
        label: "Home",
        renderIcon: (active) => (
            <Ionicons
                name={active ? "home" : "home-outline"}
                size={20}
                color={active ? "#C8FF63" : "#8C97B2"}
            />
        ),
    },
    {
        type: "tab",
        key: "Posts",
        label: "Posts",
        renderIcon: (active) => (
            <MaterialCommunityIcons
                name={active ? "chart-box" : "chart-box-outline"}
                size={21}
                color={active ? "#8FD7FF" : "#8C97B2"}
            />
        ),
    },
    {
        type: "center",
        label: "Add",
        renderIcon: () => (
            <Ionicons
                name="add"
                size={30}
                color="#0A1206"
            />
        ),
    },
    {
        type: "tab",
        key: "Category",
        label: "Category",
        renderIcon: (active) => (
            <Ionicons
                name={active ? "grid" : "grid-outline"}
                size={20}
                color={active ? "#C8FF63" : "#8C97B2"}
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
                size={22}
                color={active ? "#C8FF63" : "#8C97B2"}
            />
        ),
    },
    {
        type: "tab",
        key: "Shop",
        label: "Shop",
        renderIcon: (active) => (
            <Ionicons
                name={active ? "bag-handle" : "bag-handle-outline"}
                size={21}
                color={active ? "#C8FF63" : "#8C97B2"}
            />
        ),
    },
];

export default function BottomNavbar({
    activeTab,
    onTabPress,
    onCenterPress,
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
                                style={styles.centerSlot}
                                onPress={onCenterPress}
                            >
                                <View style={styles.centerGlow} />
                                <View style={styles.centerButton}>
                                    {item.renderIcon()}
                                </View>
                            </Pressable>
                        );
                    }

                    const isActive = activeTab === item.key;

                    return (
                        <Pressable
                            key={item.key}
                            style={styles.navItem}
                            onPress={() => onTabPress(item.key)}
                        >
                            <View style={isActive ? styles.activeIconWrap : styles.iconWrap}>
                                {item.renderIcon(isActive)}
                            </View>

                            <Text style={isActive ? styles.activeText : styles.inactiveText}>
                                {item.label}
                            </Text>
                        </Pressable>
                    );
                })}
            </View>
        </View>
    );
}
