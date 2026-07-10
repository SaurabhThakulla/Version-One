import {
    View,
    Text,
    TouchableOpacity,
    StatusBar,
} from "react-native";
import { useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { SafeAreaView } from "react-native-safe-area-context";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import CustomInput from "../../components/ui/CustomInput";
import CustomButton from "../../components/ui/CustomButton";
import SmoothScrollView from "../../components/ui/SmoothScrollView";
import TopToast from "../../components/TopToast";
import { createThemedStyles, fonts, radii } from "../../styling/theme";
import { forgotPassword } from "../../api/auth";
import { RootStackParamList } from "../../types/types";
import axios from "axios";

const BRAND_TEAL = "#1B7A6B";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

export default function ForgotPasswordScreen() {
    const navigation = useNavigation<NavigationProp>();
    const [email, setEmail] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [toastMsg, setToastMsg] = useState<string | null>(null);

    const handleSend = async () => {
        if (isSubmitting) return;
        const trimmed = email.trim();
        if (!trimmed) {
            setToastMsg("Please enter your email address.");
            return;
        }
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(trimmed)) {
            setToastMsg("Please enter a valid email address.");
            return;
        }

        try {
            setIsSubmitting(true);
            await forgotPassword(trimmed);
            navigation.navigate("ResetOtp", { email: trimmed });
        } catch (error) {
            const message = axios.isAxiosError<{ message?: string }>(error)
                ? error.response?.data?.message ?? "Failed to send reset code. Try again."
                : "Failed to send reset code. Try again.";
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
                            Forgot Password?
                        </Text>
                        <Text style={styles.headerSubtitle} numberOfLines={2} ellipsizeMode="tail">
                            Enter your email and we'll send you a reset code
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
                            Reset Password
                        </Text>
                        <Text style={styles.cardSubtitle} numberOfLines={3} ellipsizeMode="tail">
                            We'll send a 6-digit code to your email to reset your password.
                        </Text>

                        <CustomInput
                            label="Email"
                            placeholder="Enter your email address"
                            value={email}
                            onChangeText={setEmail}
                            keyboardType="email-address"
                            autoCapitalize="none"
                        />

                        <View style={{ marginTop: 16 }}>
                            <CustomButton
                                title={isSubmitting ? "Sending..." : "Send Reset Code"}
                                onPress={handleSend}
                                disabled={isSubmitting}
                            />
                        </View>

                        <View style={styles.footerRow}>
                            <Text style={styles.footerText} numberOfLines={1} ellipsizeMode="tail">
                                Remember your password?
                            </Text>
                            <TouchableOpacity onPress={() => navigation.navigate("Login")}>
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
