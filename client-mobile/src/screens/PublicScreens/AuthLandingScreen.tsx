import {
    View,
    Text,
    TouchableOpacity,
    Image,
    StatusBar,
} from "react-native";
import { useEffect, useState } from "react";
import { useNavigation } from "@react-navigation/native";
import TopToast from "../../components/TopToast";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import FontAwesome from "@expo/vector-icons/FontAwesome";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { createThemedStyles, colors, fonts, radii } from "../../styling/theme";
import { RootStackParamList } from "../../types/types";
import { useGoogleAuth } from "../../hooks/useGoogleAuth";
import AuthConsentCheckbox from "../../components/auth/AuthConsentCheckbox";

const logo = require("../../../assets/logo.png");

const BRAND_TEAL = "#2563EB";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

export default function AuthLandingScreen() {
    const navigation = useNavigation<NavigationProp>();
    const [toastMsg, setToastMsg] = useState<string | null>(null);
    const [hasAcceptedTerms, setHasAcceptedTerms] = useState(false);
    const {
        signIn: googleSignIn,
        loading: googleLoading,
        error: googleError,
    } = useGoogleAuth();

    useEffect(() => {
        if (googleError) setToastMsg(googleError);
    }, [googleError]);

    const handleGoogleSignIn = () => {
        if (!hasAcceptedTerms) {
            setToastMsg("Please accept the Terms and Privacy Policy to continue.");
            return;
        }

        void googleSignIn();
    };

    const handleSignupWithEmail = () => {
        if (!hasAcceptedTerms) {
            setToastMsg("Please accept the Terms and Privacy Policy to continue.");
            return;
        }

        navigation.navigate("Signup");
    };

    return (
        <View style={{ flex: 1, backgroundColor: BRAND_TEAL }}>
            <StatusBar barStyle="light-content" backgroundColor={BRAND_TEAL} />
            <SafeAreaView style={{ flex: 1 }}>
                {/* ── Header ── */}
                <View style={styles.header}>
                    <Image source={logo} style={styles.logo} />
                    <Text style={styles.appName} numberOfLines={1} ellipsizeMode="tail">
                        Aurax.Fit
                    </Text>
                    <Text style={styles.tagline} numberOfLines={2} ellipsizeMode="tail">
                        Your fitness & wellness companion
                    </Text>
                </View>

                {/* ── Card ── */}
                <View style={styles.card}>
                    <Text style={styles.cardTitle} numberOfLines={2} ellipsizeMode="tail">
                        Get Started
                    </Text>
                    <Text style={styles.cardSubtitle} numberOfLines={2} ellipsizeMode="tail">
                        Join thousands building better habits every day
                    </Text>

                    {/* Social Buttons */}
                    <TouchableOpacity
                        style={[styles.socialBtn, (!hasAcceptedTerms || googleLoading) && styles.authButtonDisabled]}
                        onPress={handleGoogleSignIn}
                        disabled={googleLoading}
                    >
                        <FontAwesome name="google" size={20} color="#DB4437" />
                        <Text style={styles.socialBtnText} numberOfLines={1} ellipsizeMode="tail">
                            {googleLoading ? "Signing in..." : "Continue with Google"}
                        </Text>
                    </TouchableOpacity>

                    {/*
                      Facebook auth is not wired yet. Keep the placeholder hidden
                      until the real provider flow is implemented.
                    */}

                    {/* Divider */}
                    <View style={styles.dividerRow}>
                        <View style={styles.dividerLine} />
                        <Text style={styles.dividerText}>or</Text>
                        <View style={styles.dividerLine} />
                    </View>

                    {/* Sign Up with Email */}
                    <TouchableOpacity
                        style={[styles.emailBtn, !hasAcceptedTerms && styles.authButtonDisabled]}
                        onPress={handleSignupWithEmail}
                    >
                        <Ionicons name="mail-outline" size={20} color={BRAND_TEAL} />
                        <Text style={styles.emailBtnText} numberOfLines={1} ellipsizeMode="tail">
                            Sign Up with Email
                        </Text>
                    </TouchableOpacity>

                    {/* Footer */}
                    <View style={styles.footerRow}>
                        <Text style={styles.footerText} numberOfLines={1} ellipsizeMode="tail">
                            Already have an account?
                        </Text>
                        <TouchableOpacity onPress={() => navigation.navigate("Login")}>
                            <Text style={styles.footerLink} numberOfLines={1}> Log in</Text>
                        </TouchableOpacity>
                    </View>

                    <AuthConsentCheckbox
                        checked={hasAcceptedTerms}
                        onChange={setHasAcceptedTerms}
                        actionText="I agree to the"
                        accentColor={BRAND_TEAL}
                    />
                </View>
            </SafeAreaView>
            <TopToast message={toastMsg} onHide={() => setToastMsg(null)} />
        </View>
    );
}

const styles = createThemedStyles((colors) => ({
    header: {
        alignItems: "center",
        paddingHorizontal: 24,
        paddingTop: 24,
        paddingBottom: 40,
        gap: 10,
    },
    logo: {
        width: 68,
        height: 68,
        borderRadius: radii.pill,
    },
    appName: {
        color: "#FFFFFF",
        fontSize: 32,
        fontFamily: fonts.display,
        letterSpacing: -0.6,
    },
    tagline: {
        color: "rgba(255,255,255,0.75)",
        fontSize: 14,
        fontFamily: fonts.body,
        letterSpacing: 0.1,
    },

    card: {
        flex: 1,
        backgroundColor: colors.background,
        borderTopLeftRadius: 32,
        borderTopRightRadius: 32,
        paddingHorizontal: 26,
        paddingTop: 32,
        paddingBottom: 36,
    },

    cardTitle: {
        fontSize: 24,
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
        marginBottom: 28,
    },

    socialBtn: {
        flexDirection: "row",
        alignItems: "center",
        minHeight: 54,
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: radii.button,
        paddingHorizontal: 18,
        paddingVertical: 12,
        gap: 14,
        marginBottom: 12,
    },
    socialBtnText: {
        flex: 1,
        minWidth: 0,
        fontSize: 15,
        fontFamily: fonts.labelStrong,
        color: colors.text,
        textAlign: "center",
        marginRight: 34,
    },

    authButtonDisabled: {
        opacity: 0.55,
    },

    dividerRow: {
        flexDirection: "row",
        alignItems: "center",
        marginVertical: 18,
        gap: 12,
    },
    dividerLine: {
        flex: 1,
        height: 1,
        backgroundColor: colors.border,
    },
    dividerText: {
        fontSize: 13,
        fontFamily: fonts.body,
        color: colors.textMuted,
    },

    emailBtn: {
        flexDirection: "row",
        alignItems: "center",
        minHeight: 54,
        borderWidth: 1.5,
        borderColor: BRAND_TEAL,
        borderRadius: radii.button,
        paddingHorizontal: 18,
        paddingVertical: 12,
        gap: 14,
        marginBottom: 26,
        justifyContent: "center",
    },
    emailBtnText: {
        flexShrink: 1,
        fontSize: 15,
        fontFamily: fonts.labelStrong,
        color: BRAND_TEAL,
        textAlign: "center",
    },

    footerRow: {
        flexDirection: "row",
        justifyContent: "center",
        alignItems: "center",
        flexWrap: "wrap",
        marginBottom: 18,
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
