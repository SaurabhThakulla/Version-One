import {
    View,
    Text,
    TouchableOpacity,
    Image,
    StatusBar,
} from "react-native";
import { useState, useEffect } from "react";
import FontAwesome from "@expo/vector-icons/FontAwesome";
import { useNavigation } from "@react-navigation/native";
import { SafeAreaView } from "react-native-safe-area-context";
import CustomInput from "../../components/ui/CustomInput";
import CustomButton from "../../components/ui/CustomButton";
import SmoothScrollView from "../../components/ui/SmoothScrollView";
import { createThemedStyles, colors, fonts, radii } from "../../styling/theme";
import { getAuthAccessToken, login } from "../../api/auth";
import { useAuthStore } from "../../store/authStore";
import { useGoogleAuth } from "../../hooks/useGoogleAuth";
import TopToast from "../../components/TopToast";
import axios from "axios";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { RootStackParamList } from "../../types/types";
import AuthConsentCheckbox from "../../components/auth/AuthConsentCheckbox";

const logo = require("../../../assets/logo.png");

const BRAND_BLUE = "#2563EB";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

export default function LoginScreen() {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [hasAcceptedTerms, setHasAcceptedTerms] = useState(false);
    const [toastMsg, setToastMsg] = useState<string | null>(null);

    const accessToken = useAuthStore((state) => state.accessToken);
    const pendingSignupOnboarding = useAuthStore((state) => state.pendingSignupOnboarding);
    const setAuthSession = useAuthStore((state) => state.setAuthSession);
    const navigation = useNavigation<NavigationProp>();
    const { signIn: googleSignIn, loading: googleLoading, error: googleError } = useGoogleAuth();

    useEffect(() => {
        if (accessToken) {
            navigation.reset({
                index: 0,
                routes: [{ name: pendingSignupOnboarding ? "PreSignup" : "Main" }],
            });
        }
    }, [accessToken, navigation, pendingSignupOnboarding]);

    useEffect(() => {
        if (googleError) setToastMsg(googleError);
    }, [googleError]);

    const handleLogin = async () => {
        if (isSubmitting) return;
        if (!hasAcceptedTerms) {
            setToastMsg("Please accept the Terms and Privacy Policy to continue.");
            return;
        }
        if (!email || !password) {
            setToastMsg("Please fill in email and password.");
            return;
        }
        try {
            setIsSubmitting(true);
            const response = await login({ email, password });
            const nextAccessToken = getAuthAccessToken(response);
            if (!nextAccessToken) throw new Error("Token missing from login response");
            await setAuthSession({
                accessToken: nextAccessToken,
                refreshToken: response.refreshToken ?? null,
                user: response.user ?? null,
                onboardingCompleted: response.onboardingCompleted ?? true,
            });
        } catch (error) {
            const message = axios.isAxiosError<{ message?: string }>(error)
                ? error.response?.data?.message ??
                  (error.message.includes("Network Error")
                      ? "Server didn't respond, try again"
                      : "Please check your details and try again.")
                : "Please check your details and try again.";
            setToastMsg(message);
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleGoogleSignIn = () => {
        if (!hasAcceptedTerms) {
            setToastMsg("Please accept the Terms and Privacy Policy to continue.");
            return;
        }

        void googleSignIn();
    };

    return (
        <View style={{ flex: 1, backgroundColor: BRAND_BLUE }}>
            <StatusBar barStyle="light-content" backgroundColor={BRAND_BLUE} />
            <SafeAreaView style={{ flex: 1 }}>
                {/* ── Header ── */}
                <View style={styles.header}>
                    <TouchableOpacity
                        style={styles.topRightBtn}
                        onPress={() => navigation.navigate("Signup")}
                    >
                        <Text style={styles.topRightText} numberOfLines={1} ellipsizeMode="tail">
                            New here?
                        </Text>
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
                            Welcome Back
                        </Text>
                        <Text style={styles.cardSubtitle} numberOfLines={2} ellipsizeMode="tail">
                            Use Google or your email and password
                        </Text>

                        <View style={styles.inputsGap}>
                            <CustomInput
                                label="Email"
                                placeholder="Enter your email"
                                value={email}
                                onChangeText={setEmail}
                                keyboardType="email-address"
                                autoCapitalize="none"
                            />
                            <CustomInput
                                label="Password"
                                placeholder="Enter your password"
                                value={password}
                                onChangeText={setPassword}
                                secureTextEntry
                            />
                        </View>

                        <CustomButton
                            title={isSubmitting ? "Logging in..." : "Login"}
                            onPress={handleLogin}
                            disabled={isSubmitting || !hasAcceptedTerms}
                        />

                        <TouchableOpacity
                            style={styles.forgotBtn}
                            onPress={() => navigation.navigate("ForgotPassword")}
                        >
                            <Text style={styles.forgotText} numberOfLines={1} ellipsizeMode="tail">
                                Forgot password?
                            </Text>
                        </TouchableOpacity>

                        <View style={styles.dividerRow}>
                            <View style={styles.dividerLine} />
                            <Text style={styles.dividerText} numberOfLines={1}>
                                or connect with
                            </Text>
                            <View style={styles.dividerLine} />
                        </View>

                        <View style={styles.socialRow}>
                            <TouchableOpacity
                                style={[styles.socialCircle, (!hasAcceptedTerms || googleLoading) && styles.socialDisabled]}
                                onPress={handleGoogleSignIn}
                                disabled={googleLoading}
                            >
                                <FontAwesome name="google" size={22} color="#DB4437" />
                                <Text style={styles.socialLabel} numberOfLines={1} ellipsizeMode="tail">
                                    {googleLoading ? "..." : "Google"}
                                </Text>
                            </TouchableOpacity>
                            {/*
                              Facebook and round Email auth placeholders are hidden
                              until those flows are real.
                            */}
                        </View>

                        <AuthConsentCheckbox
                            checked={hasAcceptedTerms}
                            onChange={setHasAcceptedTerms}
                            actionText="I agree to the"
                            accentColor={BRAND_BLUE}
                        />

                        <View style={styles.footerRow}>
                            <Text style={styles.footerText} numberOfLines={1} ellipsizeMode="tail">
                                Don't have an account?
                            </Text>
                            <TouchableOpacity onPress={() => navigation.navigate("Signup")}>
                                <Text style={styles.footerLink} numberOfLines={1}> Sign Up</Text>
                            </TouchableOpacity>
                        </View>

                        <Text style={styles.helpText}>
                            Need help? Contact{" "}
                            <Text style={styles.termsLink}>support@aurax.fit</Text>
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
        paddingTop: 8,
        paddingBottom: 36,
        alignItems: "center",
        justifyContent: "center",
    },
    topRightBtn: {
        position: "absolute",
        right: 24,
        top: 8,
        paddingVertical: 4,
        paddingHorizontal: 2,
        maxWidth: "45%",
    },
    topRightText: {
        color: "rgba(255,255,255,0.90)",
        fontSize: 14,
        fontFamily: fonts.labelStrong,
        letterSpacing: 0.1,
    },
    logoRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        marginTop: 22,
        maxWidth: "100%",
    },
    logo: {
        width: 48,
        height: 48,
        borderRadius: radii.pill,
    },
    appName: {
        flexShrink: 1,
        color: "#FFFFFF",
        fontSize: 30,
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
        fontSize: 23,
        fontFamily: fonts.display,
        color: colors.text,
        letterSpacing: -0.4,
        marginBottom: 4,
    },
    cardSubtitle: {
        fontSize: 14,
        fontFamily: fonts.body,
        color: colors.textMuted,
        marginBottom: 26,
        lineHeight: 20,
    },

    inputsGap: {
        gap: 4,
        marginBottom: 8,
    },

    dividerRow: {
        flexDirection: "row",
        alignItems: "center",
        marginTop: 26,
        marginBottom: 22,
        gap: 12,
    },
    dividerLine: {
        flex: 1,
        height: 1,
        backgroundColor: colors.border,
    },
    dividerText: {
        flexShrink: 0,
        fontSize: 13,
        fontFamily: fonts.body,
        color: colors.textMuted,
    },

    socialRow: {
        flexDirection: "row",
        justifyContent: "center",
        gap: 22,
        marginBottom: 26,
    },
    socialCircle: {
        width: 72,
        height: 72,
        borderRadius: 36,
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
        alignItems: "center",
        justifyContent: "center",
        gap: 5,
    },
    socialLabel: {
        fontSize: 11,
        fontFamily: fonts.label,
        color: colors.textMuted,
    },

    socialDisabled: {
        opacity: 0.55,
    },

    termsText: {
        textAlign: "center",
        fontSize: 11.5,
        fontFamily: fonts.body,
        color: colors.textMuted,
        lineHeight: 18,
        marginBottom: 18,
        paddingHorizontal: 10,
    },
    termsLink: {
        color: BRAND_BLUE,
        fontFamily: fonts.labelStrong,
    },

    footerRow: {
        flexDirection: "row",
        justifyContent: "center",
        alignItems: "center",
        flexWrap: "wrap",
        marginBottom: 14,
    },
    footerText: {
        fontSize: 13,
        fontFamily: fonts.body,
        color: colors.textMuted,
    },
    footerLink: {
        fontSize: 13,
        fontFamily: fonts.labelStrong,
        color: BRAND_BLUE,
    },

    helpText: {
        textAlign: "center",
        fontSize: 11.5,
        fontFamily: fonts.body,
        color: colors.textMuted,
        lineHeight: 18,
    },

    forgotBtn: {
        alignSelf: "flex-end",
        paddingVertical: 6,
        marginTop: 4,
        marginBottom: 2,
    },
    forgotText: {
        fontSize: 13,
        fontFamily: fonts.labelStrong,
        color: BRAND_BLUE,
    },
}));
