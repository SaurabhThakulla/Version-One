import {
    View,
    Text,
    TouchableOpacity,
    Image,
    StatusBar,
} from "react-native";
import { useState, useEffect } from "react";
import { useNavigation } from "@react-navigation/native";
import { SafeAreaView } from "react-native-safe-area-context";
import CustomInput from "../../components/ui/CustomInput";
import CustomButton from "../../components/ui/CustomButton";
import SmoothScrollView from "../../components/ui/SmoothScrollView";
import { createThemedStyles, brandBlue, colors, fonts, radii } from "../../styling/theme";
import { getAuthAccessToken, login } from "../../api/auth";
import { useAuthStore } from "../../store/authStore";
import { useGoogleAuth } from "../../hooks/useGoogleAuth";
import TopToast from "../../components/TopToast";
import axios from "axios";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { RootStackParamList } from "../../types/types";
import AuthConsentCheckbox from "../../components/auth/AuthConsentCheckbox";
import GoogleAuthButton from "../../components/auth/GoogleAuthButton";

const logo = require("../../../assets/logo.png");


type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

export default function LoginScreen() {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [hasAcceptedTerms, setHasAcceptedTerms] = useState(false);
    const [toastMsg, setToastMsg] = useState<string | null>(null);

    const accessToken = useAuthStore((state) => state.accessToken);
    const setAuthSession = useAuthStore((state) => state.setAuthSession);
    const navigation = useNavigation<NavigationProp>();
    const { signIn: googleSignIn, loading: googleLoading, error: googleError } = useGoogleAuth();

    // Navigation after sign-in is driven by the gate in AppNavigator, which
    // swaps the whole stack once a token exists. Resetting here would race it
    // and could target a route the new stack does not register.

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
        <View style={{ flex: 1, backgroundColor: brandBlue }}>
            <StatusBar barStyle="light-content" />
            <SafeAreaView style={{ flex: 1 }}>
                {/* ── Header ── */}
                {/* No "New here?" affordance up here: the footer link below
                    already goes to Signup, and two controls for one destination
                    just cost the header a row. */}
                <View style={styles.header}>
                    <View style={styles.logoRow}>
                        <Image source={logo} style={styles.logo} />
                        <Text style={styles.appName} numberOfLines={1} ellipsizeMode="tail">
                            Aurax Fit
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

                        {/* Not disabled on consent. Both handlers already toast
                            "Please accept the Terms and Privacy Policy", but a
                            disabled button swallows the press, so the screen
                            just went dead with no explanation. */}
                        <CustomButton
                            title={isSubmitting ? "Logging in..." : "Login"}
                            onPress={handleLogin}
                            disabled={isSubmitting}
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
                                or
                            </Text>
                            <View style={styles.dividerLine} />
                        </View>

                        <View style={styles.socialRow}>
                            <GoogleAuthButton
                                label="Continue with Google"
                                loading={googleLoading}
                                onPress={handleGoogleSignIn}
                            />
                        </View>

                        <AuthConsentCheckbox
                            checked={hasAcceptedTerms}
                            onChange={setHasAcceptedTerms}
                            actionText="I agree to the"
                            accentColor={brandBlue}
                        />

                        {/* Support contact lived here too, but "Forgot password?"
                            above already covers why someone is stuck on this
                            screen. */}
                        <View style={styles.footerRow}>
                            <Text style={styles.footerText} numberOfLines={1} ellipsizeMode="tail">
                                Don't have an account?
                            </Text>
                            <TouchableOpacity onPress={() => navigation.navigate("Signup")}>
                                <Text style={styles.footerLink} numberOfLines={1}> Sign Up</Text>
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
        paddingTop: 8,
        paddingBottom: 36,
        alignItems: "center",
        justifyContent: "center",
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
        // Carries the gap the removed subtitle used to hold, so the title does
        // not sit on top of the first field.
        marginBottom: 26,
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
        marginBottom: 26,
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
        color: brandBlue,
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
        color: brandBlue,
    },
}));
