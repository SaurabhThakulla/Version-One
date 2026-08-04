import {
    View,
    Text,
    TouchableOpacity,
    TextInput,
    StatusBar,
} from "react-native";
import { useEffect, useRef, useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation, useRoute, RouteProp } from "@react-navigation/native";
import { SafeAreaView } from "react-native-safe-area-context";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { createThemedStyles, colors, fonts, radii } from "../../styling/theme";
import { getAuthAccessToken, signup, sendSignupOtp } from "../../api/auth";
import { useAuthStore } from "../../store/authStore";
import { getLocalOnboardingPlan } from "../../store/onboardingPlanStore";
import TopToast from "../../components/TopToast";
import { RootStackParamList } from "../../types/types";
import axios from "axios";

const BRAND_TEAL = "#1B7A6B";
const OTP_LENGTH = 6;
const OTP_TIMEOUT_SECONDS = 5 * 60;
const RESEND_COOLDOWN_SECONDS = 60;

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;
type RouteProps = RouteProp<RootStackParamList, "SignupOtp">;

export default function OtpScreen() {
    const navigation = useNavigation<NavigationProp>();
    const route = useRoute<RouteProps>();
    const { email, username, password } = route.params;

    const [otp, setOtp] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isResending, setIsResending] = useState(false);
    const [toastMsg, setToastMsg] = useState<string | null>(null);
    const [secondsLeft, setSecondsLeft] = useState(OTP_TIMEOUT_SECONDS);
    const [resendCooldown, setResendCooldown] = useState(RESEND_COOLDOWN_SECONDS);
    const inputRef = useRef<TextInput>(null);

    const setAuthSession = useAuthStore((state) => state.setAuthSession);
    const completeSignupOnboarding = useAuthStore((state) => state.completeSignupOnboarding);

    useEffect(() => {
        const id = setInterval(() => {
            setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
            setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
        }, 1000);
        return () => clearInterval(id);
    }, []);

    const minutes = Math.floor(secondsLeft / 60);
    const seconds = String(secondsLeft % 60).padStart(2, "0");
    const isExpired = secondsLeft === 0;
    const canResend = resendCooldown === 0 && !isResending;

    const handleVerify = async () => {
        if (isSubmitting) return;
        if (otp.length < OTP_LENGTH) {
            setToastMsg(`Please enter the ${OTP_LENGTH}-digit code.`);
            return;
        }
        try {
            setIsSubmitting(true);
            const response = await signup({ username, email, password, otp });
            const nextAccessToken = getAuthAccessToken(response);
            if (!nextAccessToken) throw new Error("Token missing");
            await setAuthSession({
                accessToken: nextAccessToken,
                refreshToken: response.refreshToken ?? null,
                user: response.user ?? null,
                onboardingCompleted: response.onboardingCompleted ?? false,
            });

            // Onboarding ran before this account existed, so its completion
            // could not be recorded server side at the time. Now that a token
            // exists, sync it. Failing here must not block the signup: the
            // plan is already stored on the device.
            if (await getLocalOnboardingPlan()) {
                try {
                    await completeSignupOnboarding();
                } catch {
                    // Retried the next time onboarding completion is needed.
                }
            }
        } catch (error) {
            const message = axios.isAxiosError<{ message?: string }>(error)
                ? error.response?.data?.message ?? "Signup failed. Please try again."
                : "Signup failed. Please try again.";
            setToastMsg(message);
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleResend = async () => {
        if (!canResend) return;
        try {
            setIsResending(true);
            setOtp("");
            await sendSignupOtp(email);
            setSecondsLeft(OTP_TIMEOUT_SECONDS);
            setResendCooldown(RESEND_COOLDOWN_SECONDS);
            setToastMsg("A new code has been sent to your email.");
        } catch (error) {
            const message = axios.isAxiosError<{ message?: string }>(error)
                ? error.response?.data?.message ?? "Failed to resend code. Please try again."
                : "Failed to resend code. Please try again.";
            setToastMsg(message);
        } finally {
            setIsResending(false);
        }
    };

    const filledDigits = otp.split("");

    return (
        <View style={{ flex: 1, backgroundColor: BRAND_TEAL }}>
            <StatusBar barStyle="light-content" />
            <SafeAreaView style={{ flex: 1 }}>
                {/* ── Header ── */}
                <View style={styles.header}>
                    <TouchableOpacity
                        style={styles.backBtn}
                        onPress={() => navigation.goBack()}
                    >
                        <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
                    </TouchableOpacity>

                    <View style={styles.headerContent}>
                        <Text style={styles.headerTitle} numberOfLines={2} ellipsizeMode="tail">
                            Check your email
                        </Text>
                        <Text style={styles.headerSubtitle} numberOfLines={2} ellipsizeMode="tail">
                            We sent a {OTP_LENGTH}-digit code to
                        </Text>
                        <Text style={styles.emailHighlight} numberOfLines={1} ellipsizeMode="tail">
                            {email}
                        </Text>
                    </View>
                </View>

                {/* ── Card ── */}
                <View style={styles.card}>
                    <Text style={styles.cardTitle} numberOfLines={2} ellipsizeMode="tail">
                        Enter Verification Code
                    </Text>
                    <Text style={styles.cardSubtitle} numberOfLines={3} ellipsizeMode="tail">
                        {isExpired
                            ? "Your code has expired. Tap Resend to get a new one."
                            : `Enter the ${OTP_LENGTH}-digit code sent to your email. Expires in ${minutes}:${seconds}.`}
                    </Text>

                    {/* OTP Boxes — tap anywhere to focus hidden input */}
                    <TouchableOpacity
                        style={styles.otpRow}
                        activeOpacity={1}
                        onPress={() => inputRef.current?.focus()}
                    >
                        {Array.from({ length: OTP_LENGTH }).map((_, i) => {
                            const digit = filledDigits[i] ?? "";
                            const isFocused = otp.length === i;
                            return (
                                <View
                                    key={i}
                                    style={[
                                        styles.otpBox,
                                        digit ? styles.otpBoxFilled : null,
                                        isFocused ? styles.otpBoxFocused : null,
                                    ]}
                                >
                                    <Text style={styles.otpDigit}>{digit}</Text>
                                    {isFocused && !digit && (
                                        <View style={styles.cursor} />
                                    )}
                                </View>
                            );
                        })}
                    </TouchableOpacity>

                    {/* Hidden input that captures key presses */}
                    <TextInput
                        ref={inputRef}
                        value={otp}
                        onChangeText={(text) => {
                            const digits = text.replace(/[^0-9]/g, "").slice(0, OTP_LENGTH);
                            setOtp(digits);
                        }}
                        keyboardType="number-pad"
                        maxLength={OTP_LENGTH}
                        style={styles.hiddenInput}
                        autoFocus
                    />

                    {/* Verify Button */}
                    <TouchableOpacity
                        style={[
                            styles.verifyBtn,
                            (otp.length < OTP_LENGTH || isSubmitting) && styles.verifyBtnDisabled,
                        ]}
                        onPress={handleVerify}
                        disabled={otp.length < OTP_LENGTH || isSubmitting}
                        activeOpacity={otp.length === OTP_LENGTH ? 0.85 : 1}
                    >
                        <Text
                            style={[
                                styles.verifyBtnText,
                                (otp.length < OTP_LENGTH || isSubmitting) && styles.verifyBtnTextDisabled,
                            ]}
                            numberOfLines={1}
                            ellipsizeMode="tail"
                        >
                            {isSubmitting ? "Creating account..." : "Verify & Continue"}
                        </Text>
                    </TouchableOpacity>

                    {/* Resend */}
                    <View style={styles.resendRow}>
                        <Text style={styles.resendText} numberOfLines={1} ellipsizeMode="tail">
                            Didn't receive the code?
                        </Text>
                        <TouchableOpacity onPress={handleResend} disabled={!canResend}>
                            <Text
                                style={[styles.resendLink, !canResend && styles.resendLinkDisabled]}
                                numberOfLines={1}
                                ellipsizeMode="tail"
                            >
                                {isResending
                                    ? " Sending..."
                                    : resendCooldown > 0
                                    ? ` Resend in ${resendCooldown}s`
                                    : " Resend"}
                            </Text>
                        </TouchableOpacity>
                    </View>

                    <View style={styles.changeEmailRow}>
                        <TouchableOpacity onPress={() => navigation.goBack()}>
                            <Text style={styles.changeEmailLink} numberOfLines={1} ellipsizeMode="tail">
                                Change email address
                            </Text>
                        </TouchableOpacity>
                    </View>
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
        gap: 4,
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
        marginTop: 4,
    },
    emailHighlight: {
        color: "#FFFFFF",
        fontSize: 14,
        fontFamily: fonts.labelStrong,
    },

    card: {
        flex: 1,
        backgroundColor: colors.background,
        borderTopLeftRadius: 32,
        borderTopRightRadius: 32,
        paddingHorizontal: 26,
        paddingTop: 30,
        paddingBottom: 36,
    },

    cardTitle: {
        fontSize: 21,
        fontFamily: fonts.display,
        color: colors.text,
        letterSpacing: -0.3,
        marginBottom: 6,
    },
    cardSubtitle: {
        fontSize: 14,
        fontFamily: fonts.body,
        color: colors.textMuted,
        lineHeight: 20,
        marginBottom: 32,
    },

    otpRow: {
        flexDirection: "row",
        justifyContent: "center",
        gap: 6,
        marginBottom: 36,
    },
    otpBox: {
        flex: 1,
        maxWidth: 48,
        minHeight: 54,
        aspectRatio: 0.86,
        borderRadius: 12,
        borderWidth: 1.5,
        borderColor: colors.border,
        backgroundColor: colors.card,
        alignItems: "center",
        justifyContent: "center",
    },
    otpBoxFilled: {
        borderColor: BRAND_TEAL,
        backgroundColor: colors.card,
    },
    otpBoxFocused: {
        borderColor: BRAND_TEAL,
        borderWidth: 2,
    },
    otpDigit: {
        fontSize: 22,
        fontFamily: fonts.display,
        color: colors.text,
        letterSpacing: 0,
    },
    cursor: {
        width: 2,
        height: 22,
        backgroundColor: BRAND_TEAL,
        borderRadius: 1,
    },

    hiddenInput: {
        position: "absolute",
        opacity: 0,
        width: 1,
        height: 1,
    },

    verifyBtn: {
        minHeight: 54,
        backgroundColor: BRAND_TEAL,
        borderRadius: radii.button,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: 16,
        paddingVertical: 12,
        marginBottom: 20,
    },
    verifyBtnDisabled: {
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
    },
    verifyBtnText: {
        color: "#FFFFFF",
        fontSize: 15,
        fontFamily: fonts.labelStrong,
        letterSpacing: 0.1,
    },
    verifyBtnTextDisabled: {
        color: colors.textMuted,
    },

    resendRow: {
        flexDirection: "row",
        justifyContent: "center",
        alignItems: "center",
        flexWrap: "wrap",
        marginBottom: 12,
    },
    resendText: {
        fontSize: 13,
        fontFamily: fonts.body,
        color: colors.textMuted,
    },
    resendLink: {
        fontSize: 13,
        fontFamily: fonts.labelStrong,
        color: BRAND_TEAL,
    },
    resendLinkDisabled: {
        color: colors.textMuted,
    },

    changeEmailRow: {
        alignItems: "center",
    },
    changeEmailLink: {
        fontSize: 13,
        fontFamily: fonts.body,
        color: colors.textMuted,
        textDecorationLine: "underline",
    },
}));
