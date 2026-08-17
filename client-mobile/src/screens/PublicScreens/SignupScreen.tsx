import {
    View,
    Text,
    TouchableOpacity,
    Image,
    StatusBar,
} from "react-native";
import { useEffect, useState } from "react";
import { useNavigation } from "@react-navigation/native";
import { SafeAreaView } from "react-native-safe-area-context";
import CustomInput from "../../components/ui/CustomInput";
import CustomButton from "../../components/ui/CustomButton";
import SmoothScrollView from "../../components/ui/SmoothScrollView";
import { createThemedStyles, brandBlue, colors, fonts, radii } from "../../styling/theme";
import TopToast from "../../components/TopToast";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { RootStackParamList } from "../../types/types";
import { useGoogleAuth } from "../../hooks/useGoogleAuth";
import AuthConsentCheckbox from "../../components/auth/AuthConsentCheckbox";
import GoogleAuthButton from "../../components/auth/GoogleAuthButton";

const logo = require("../../../assets/logo.png");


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
        <View style={{ flex: 1, backgroundColor: brandBlue }}>
            <StatusBar barStyle="light-content" />
            <SafeAreaView style={{ flex: 1 }}>
                {/* Header */}
                {/* No "Already a user?" affordance up here: the footer link
                    below already goes to Login, and two controls for one
                    destination just cost the header a row. */}
                <View style={styles.header}>
                    <View style={styles.logoRow}>
                        <Image source={logo} style={styles.logo} />
                        <Text style={styles.appName} numberOfLines={1} ellipsizeMode="tail">
                            Aurax Fit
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
                        <CustomInput
                            label="Email"
                            placeholder="Enter your email"
                            value={email}
                            onChangeText={setEmail}
                            keyboardType="email-address"
                            autoCapitalize="none"
                        />

                        {/* Not disabled on consent. Both handlers already toast
                            "Please accept the Terms and Privacy Policy", but a
                            disabled button swallows the press, so the screen
                            just went dead with no explanation. */}
                        <View style={{ marginTop: 8 }}>
                            <CustomButton
                                title="Send Verification Code"
                                onPress={handleContinue}
                            />
                        </View>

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

                        <View style={styles.footerRow}>
                            <Text style={styles.footerText} numberOfLines={1} ellipsizeMode="tail">
                                Already have an account?
                            </Text>
                            <TouchableOpacity onPress={() => navigation.navigate("Login")}>
                                <Text style={styles.footerLink} numberOfLines={1}> Login</Text>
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
        fontSize: 22,
        fontFamily: fonts.display,
        color: colors.text,
        letterSpacing: -0.4,
        // Carries the gap the removed subtitle used to hold, so the title does
        // not sit on top of the email field.
        marginBottom: 24,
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
}));
