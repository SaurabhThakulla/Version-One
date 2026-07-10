import {
    View,
    Text,
    TouchableOpacity,
    Image,
    StatusBar,
} from "react-native";
import { useEffect, useState } from "react";
import FontAwesome from "@expo/vector-icons/FontAwesome";
import { useNavigation } from "@react-navigation/native";
import { SafeAreaView } from "react-native-safe-area-context";
import CustomInput from "../../components/ui/CustomInput";
import CustomButton from "../../components/ui/CustomButton";
import SmoothScrollView from "../../components/ui/SmoothScrollView";
import { createThemedStyles, colors, fonts, radii } from "../../styling/theme";
import TopToast from "../../components/TopToast";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { RootStackParamList } from "../../types/types";
import { useGoogleAuth } from "../../hooks/useGoogleAuth";
import AuthConsentCheckbox from "../../components/auth/AuthConsentCheckbox";

const logo = require("../../../assets/logo.png");

const BRAND_TEAL = "#1B7A6B";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

export default function SignupScreen() {
    const [email, setEmail] = useState("");
    const [hasAcceptedTerms, setHasAcceptedTerms] = useState(false);
    const [toastMsg, setToastMsg] = useState<string | null>(null);
    const navigation = useNavigation<NavigationProp>();
    const { signIn: googleSignIn, loading: googleLoading, error: googleError } = useGoogleAuth();

    useEffect(() => {
        if (googleError) setToastMsg(googleError);
    }, [googleError]);

    const handleContinue = () => {
        if (!hasAcceptedTerms) {
            setToastMsg("Please accept the Terms and Privacy Policy to continue.");
            return;
        }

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
        navigation.navigate("SignupDetails", { email: trimmed });
    };

    const handleGoogleSignIn = () => {
        if (!hasAcceptedTerms) {
            setToastMsg("Please accept the Terms and Privacy Policy to continue.");
            return;
        }

        void googleSignIn();
    };

    return (
        <View style={{ flex: 1, backgroundColor: BRAND_TEAL }}>
            <StatusBar barStyle="light-content" backgroundColor={BRAND_TEAL} />
            <SafeAreaView style={{ flex: 1 }}>
                {/* Header */}
                <View style={styles.header}>
                    <TouchableOpacity
                        style={styles.topRightBtn}
                        onPress={() => navigation.navigate("Login")}
                    >
                        <Text style={styles.topRightText} numberOfLines={1} ellipsizeMode="tail">
                            Already a user?
                        </Text>
                    </TouchableOpacity>

                    <View style={styles.logoRow}>
                        <Image source={logo} style={styles.logo} />
                        <Text style={styles.appName} numberOfLines={1} ellipsizeMode="tail">
                            Aurax.Fit
                        </Text>
                    </View>
                </View>

                {/* Card */}
                <View style={styles.card}>
                    <SmoothScrollView
                        contentContainerStyle={styles.scrollContent}
                        keyboardShouldPersistTaps="handled"
                        showsVerticalScrollIndicator={false}
                    >
                        <Text style={styles.cardTitle} numberOfLines={2} ellipsizeMode="tail">
                            Let's Create Your Account
                        </Text>
                        <Text style={styles.cardSubtitle} numberOfLines={2} ellipsizeMode="tail">
                            Enter your email to get started
                        </Text>

                        <CustomInput
                            label="Email"
                            placeholder="Enter your email"
                            value={email}
                            onChangeText={setEmail}
                            keyboardType="email-address"
                            autoCapitalize="none"
                        />

                        <View style={{ marginTop: 8 }}>
                            <CustomButton
                                title="Send Verification Code"
                                onPress={handleContinue}
                                disabled={!hasAcceptedTerms}
                            />
                        </View>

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
                              Facebook and round Email signup placeholders are hidden
                              until those flows are real.
                            */}
                        </View>

                        <AuthConsentCheckbox
                            checked={hasAcceptedTerms}
                            onChange={setHasAcceptedTerms}
                            actionText="I agree to the"
                            accentColor={BRAND_TEAL}
                        />

                        <View style={styles.footerRow}>
                            <Text style={styles.footerText} numberOfLines={1} ellipsizeMode="tail">
                                Already have an account?
                            </Text>
                            <TouchableOpacity onPress={() => navigation.navigate("Login")}>
                                <Text style={styles.footerLink} numberOfLines={1}> Login</Text>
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
        marginBottom: 24,
        lineHeight: 20,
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
        color: BRAND_TEAL,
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
        color: BRAND_TEAL,
    },

    helpText: {
        textAlign: "center",
        fontSize: 11.5,
        fontFamily: fonts.body,
        color: colors.textMuted,
        lineHeight: 18,
    },
}));
