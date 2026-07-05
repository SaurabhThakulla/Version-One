import {
    View,
    Text,
    TouchableOpacity,
    StatusBar,
} from "react-native";
import { useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation, useRoute, RouteProp } from "@react-navigation/native";
import { SafeAreaView } from "react-native-safe-area-context";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import CustomInput from "../../components/ui/CustomInput";
import CustomButton from "../../components/ui/CustomButton";
import SmoothScrollView from "../../components/ui/SmoothScrollView";
import TopToast from "../../components/TopToast";
import { createThemedStyles, fonts, radii } from "../../styling/theme";
import { resetPassword } from "../../api/auth";
import { RootStackParamList } from "../../types/types";
import axios from "axios";

const BRAND_TEAL = "#1B7A6B";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;
type RouteProps = RouteProp<RootStackParamList, "NewPassword">;

export default function NewPasswordScreen() {
    const navigation = useNavigation<NavigationProp>();
    const route = useRoute<RouteProps>();
    const { resetToken } = route.params;

    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [toastMsg, setToastMsg] = useState<string | null>(null);

    const handleReset = async () => {
        if (isSubmitting) return;
        if (password.length < 8) {
            setToastMsg("Password must be at least 8 characters.");
            return;
        }
        if (password !== confirmPassword) {
            setToastMsg("Passwords don't match.");
            return;
        }

        try {
            setIsSubmitting(true);
            const data = await resetPassword(resetToken, password);
            if (!data.success) {
                setToastMsg(data.message || "Failed to reset password.");
                return;
            }
            navigation.reset({ index: 0, routes: [{ name: "Login" }] });
        } catch (error) {
            const message = axios.isAxiosError<{ message?: string }>(error)
                ? error.response?.data?.message ?? "Failed to reset password. The link may have expired."
                : "Failed to reset password. The link may have expired.";
            setToastMsg(message);
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <View style={{ flex: 1, backgroundColor: BRAND_TEAL }}>
            <StatusBar barStyle="light-content" backgroundColor={BRAND_TEAL} />
            <SafeAreaView style={{ flex: 1 }}>
                <View style={styles.header}>
                    <TouchableOpacity
                        style={styles.backBtn}
                        onPress={() => navigation.goBack()}
                    >
                        <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
                    </TouchableOpacity>
                    <View style={styles.headerContent}>
                        <Text style={styles.headerTitle} numberOfLines={2} ellipsizeMode="tail">
                            New Password
                        </Text>
                        <Text style={styles.headerSubtitle} numberOfLines={2} ellipsizeMode="tail">
                            Create a strong password for your account
                        </Text>
                    </View>
                </View>

                <View style={styles.card}>
                    <SmoothScrollView
                        contentContainerStyle={styles.scrollContent}
                        keyboardShouldPersistTaps="handled"
                        showsVerticalScrollIndicator={false}
                    >
                        <Text style={styles.cardTitle} numberOfLines={2} ellipsizeMode="tail">
                            Set New Password
                        </Text>
                        <Text style={styles.cardSubtitle} numberOfLines={3} ellipsizeMode="tail">
                            Your new password must be at least 8 characters long.
                        </Text>

                        <View style={styles.inputsGap}>
                            <CustomInput
                                label="New Password"
                                placeholder="Enter new password"
                                value={password}
                                onChangeText={setPassword}
                                secureTextEntry
                            />
                            <CustomInput
                                label="Confirm Password"
                                placeholder="Re-enter new password"
                                value={confirmPassword}
                                onChangeText={setConfirmPassword}
                                secureTextEntry
                            />
                        </View>

                        <View style={{ marginTop: 8 }}>
                            <CustomButton
                                title={isSubmitting ? "Resetting..." : "Reset Password"}
                                onPress={handleReset}
                                disabled={isSubmitting}
                            />
                        </View>

                        <View style={styles.footerRow}>
                            <Text style={styles.footerText} numberOfLines={1} ellipsizeMode="tail">
                                Remember your password?
                            </Text>
                            <TouchableOpacity
                                onPress={() => navigation.reset({ index: 0, routes: [{ name: "Login" }] })}
                            >
                                <Text style={styles.footerLink} numberOfLines={1}> Log in</Text>
                            </TouchableOpacity>
                        </View>
                    </SmoothScrollView>
                </View>
            </SafeAreaView>
            <TopToast message={toastMsg} onHide={() => setToastMsg(null)} />
        </View>
    );
}

const styles = createThemedStyles((colors) => ({
    header: {
        paddingHorizontal: 24,
        paddingTop: 10,
        paddingBottom: 36,
    },
    backBtn: {
        width: 40,
        height: 40,
        borderRadius: radii.button,
        backgroundColor: "rgba(255,255,255,0.18)",
        alignItems: "center",
        justifyContent: "center",
        marginBottom: 20,
    },
    headerContent: {
        gap: 6,
    },
    headerTitle: {
        color: "#FFFFFF",
        fontSize: 26,
        fontFamily: fonts.display,
        letterSpacing: -0.4,
    },
    headerSubtitle: {
        color: "rgba(255,255,255,0.75)",
        fontSize: 14,
        fontFamily: fonts.body,
        lineHeight: 20,
    },
    card: {
        flex: 1,
        backgroundColor: colors.background,
        borderTopLeftRadius: 32,
        borderTopRightRadius: 32,
        overflow: "hidden",
    },
    scrollContent: {
        flexGrow: 1,
        paddingHorizontal: 26,
        paddingTop: 30,
        paddingBottom: 36,
    },
    cardTitle: {
        fontSize: 22,
        fontFamily: fonts.display,
        color: colors.text,
        letterSpacing: -0.4,
        marginBottom: 6,
    },
    cardSubtitle: {
        fontSize: 14,
        fontFamily: fonts.body,
        color: colors.textMuted,
        lineHeight: 20,
        marginBottom: 26,
    },
    inputsGap: {
        gap: 4,
        marginBottom: 8,
    },
    footerRow: {
        flexDirection: "row",
        justifyContent: "center",
        alignItems: "center",
        flexWrap: "wrap",
        marginTop: 24,
    },
    footerText: {
        fontSize: 13,
        fontFamily: fonts.body,
        color: colors.textMuted,
    },
    footerLink: {
        fontSize: 13,
        fontFamily: fonts.labelStrong,
        color: BRAND_TEAL,
    },
}));
