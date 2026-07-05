import {
    View,
    Text,
    TouchableOpacity,
    Image,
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
import { createThemedStyles, fonts, radii } from "../../styling/theme";
import TopToast from "../../components/TopToast";
import { sendSignupOtp } from "../../api/auth";
import { RootStackParamList } from "../../types/types";
import axios from "axios";
import { LEGAL_LINKS, openLegalLink } from "../../config/legalLinks";

const logo = require("../../../assets/logo.png");

const BRAND_TEAL = "#1B7A6B";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;
type RouteProps = RouteProp<RootStackParamList, "SignupDetails">;

export default function SignupDetailsScreen() {
    const navigation = useNavigation<NavigationProp>();
    const route = useRoute<RouteProps>();
    const { email } = route.params;

    const [username, setUsername] = useState("");
    const [password, setPassword] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [toastMsg, setToastMsg] = useState<string | null>(null);

    const handleContinue = async () => {
        if (isSubmitting) return;
        const trimmedUsername = username.trim();
        if (trimmedUsername.length < 5) {
            setToastMsg("Username must be at least 5 characters.");
            return;
        }
        if (password.length < 8) {
            setToastMsg("Password must be at least 8 characters.");
            return;
        }

        try {
            setIsSubmitting(true);
            await sendSignupOtp(email);
            navigation.navigate("SignupOtp", { email, username: trimmedUsername, password });
        } catch (error) {
            // A 429 means a code was sent very recently and is still valid, so
            // don't block the user — take them to the OTP step to enter the code
            // they already received instead of sending (and charging) a new one.
            if (axios.isAxiosError(error) && error.response?.status === 429) {
                navigation.navigate("SignupOtp", { email, username: trimmedUsername, password });
                return;
            }
            const message = axios.isAxiosError<{ message?: string }>(error)
                ? error.response?.data?.message ?? "Couldn't send the verification code. Try again."
                : "Couldn't send the verification code. Try again.";
            setToastMsg(message);
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <View style={{ flex: 1, backgroundColor: BRAND_TEAL }}>
            <StatusBar barStyle="light-content" backgroundColor={BRAND_TEAL} />
            <SafeAreaView style={{ flex: 1 }}>
                {/* ── Header ── */}
                <View style={styles.header}>
                    <TouchableOpacity
                        style={styles.backBtn}
                        onPress={() => navigation.goBack()}
                    >
                        <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
                    </TouchableOpacity>

                    <View style={styles.logoRow}>
                        <Image source={logo} style={styles.logo} />
                        <Text style={styles.appName} numberOfLines={1} ellipsizeMode="tail">
                            Aurax.Fit
                        </Text>
                    </View>
                </View>

                {/* ── Card ── */}
                <View style={styles.card}>
                    <SmoothScrollView
                        contentContainerStyle={styles.scrollContent}
                        keyboardShouldPersistTaps="handled"
                        showsVerticalScrollIndicator={false}
                    >
                        <Text style={styles.cardTitle} numberOfLines={2} ellipsizeMode="tail">
                            Almost there!
                        </Text>
                        <Text style={styles.cardSubtitle} numberOfLines={3} ellipsizeMode="tail">
                            Set up your username and password for{" "}
                            <Text style={styles.emailText}>{email}</Text>
                        </Text>

                        <View style={styles.inputsGap}>
                            <CustomInput
                                label="Username"
                                placeholder="Choose a username"
                                value={username}
                                onChangeText={setUsername}
                                autoCapitalize="none"
                            />
                            <CustomInput
                                label="Password"
                                placeholder="Create a password (min 8 chars)"
                                value={password}
                                onChangeText={setPassword}
                                secureTextEntry
                            />
                        </View>

                        <CustomButton
                            title={isSubmitting ? "Sending code..." : "Continue"}
                            onPress={handleContinue}
                            disabled={isSubmitting}
                        />

                        <View style={styles.stepRow}>
                            <View style={[styles.stepDot, styles.stepDotDone]} />
                            <View style={[styles.stepDot, styles.stepDotActive]} />
                            <View style={styles.stepDot} />
                        </View>

                        <Text style={styles.stepLabel} numberOfLines={1} ellipsizeMode="tail">
                            Step 2 of 3 - Set up profile
                        </Text>

                        <Text style={styles.termsText}>
                            By creating your account, you agree to our{" "}
                            <Text
                                style={styles.termsLink}
                                onPress={() => openLegalLink(LEGAL_LINKS.termsAndConditions)}
                            >
                                Terms and Conditions
                            </Text>
                            {" "}and{" "}
                            <Text
                                style={styles.termsLink}
                                onPress={() => openLegalLink(LEGAL_LINKS.privacyPolicy)}
                            >
                                Privacy Policy
                            </Text>
                        </Text>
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
        paddingBottom: 32,
    },
    backBtn: {
        width: 40,
        height: 40,
        borderRadius: radii.button,
        backgroundColor: "rgba(255,255,255,0.18)",
        alignItems: "center",
        justifyContent: "center",
        marginBottom: 18,
    },
    logoRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        maxWidth: "100%",
    },
    logo: {
        width: 44,
        height: 44,
        borderRadius: radii.pill,
    },
    appName: {
        flexShrink: 1,
        color: "#FFFFFF",
        fontSize: 26,
        fontFamily: fonts.display,
        letterSpacing: -0.5,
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
        marginBottom: 26,
        lineHeight: 22,
    },
    emailText: {
        color: BRAND_TEAL,
        fontFamily: fonts.labelStrong,
    },

    inputsGap: {
        gap: 4,
        marginBottom: 8,
    },

    stepRow: {
        flexDirection: "row",
        justifyContent: "center",
        gap: 8,
        marginTop: 28,
        marginBottom: 8,
    },
    stepDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: colors.border,
    },
    stepDotDone: {
        backgroundColor: BRAND_TEAL,
        opacity: 0.5,
    },
    stepDotActive: {
        backgroundColor: BRAND_TEAL,
        width: 20,
        opacity: 1,
    },
    stepLabel: {
        textAlign: "center",
        fontSize: 12,
        fontFamily: fonts.body,
        color: colors.textMuted,
        marginBottom: 24,
    },

    termsText: {
        textAlign: "center",
        fontSize: 11.5,
        fontFamily: fonts.body,
        color: colors.textMuted,
        lineHeight: 18,
        paddingHorizontal: 10,
    },
    termsLink: {
        color: BRAND_TEAL,
        fontFamily: fonts.labelStrong,
    },
}));
