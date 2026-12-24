import { useEffect, useState } from "react";
import { ActivityIndicator, Linking, ScrollView, Text, TextInput, TouchableOpacity, View } from "react-native";
import QRCode from "react-native-qrcode-svg";

import { getUserFriendlyApiErrorMessage } from "../api/axios";
import { getUpiOrder, reportUpiPayment, type UpiOrder } from "../api/shop";
import { useAuthStore } from "../store/authStore";
import { useUpiPaymentStore } from "../store/upiPaymentStore";
import { colors, createThemedStyles, fonts, radii, spacing } from "../styling/theme";
import SequencedBottomSheetModal from "./ui/SequencedBottomSheetModal";

const POLL_MS = 6000;
// Most payments confirm by themselves, so the form waits this long for them.
const REPORT_AFTER_MS = 5 * 60 * 1000;

/** The UPI checkout for buyers in India. Opened with useUpiPaymentStore's pay(). */
export default function UpiPaymentSheet() {
    const order = useUpiPaymentStore((state) => state.order);
    return order ? <UpiPayment key={order.id} initialOrder={order} /> : null;
}

function UpiPayment({ initialOrder }: { initialOrder: UpiOrder }) {
    const token = useAuthStore((state) => state.accessToken);
    const finish = useUpiPaymentStore((state) => state.finish);
    const [order, setOrder] = useState(initialOrder);
    const [utr, setUtr] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [isSending, setIsSending] = useState(false);
    const [hasWaited, setHasWaited] = useState(false);
    const isPending = order.status === "pending";
    const canReport = !order.confirmsByItself || hasWaited;
    const amount = `₹${(order.amountMinor / 100).toFixed(2)}`;

    useEffect(() => {
        if (!token || !isPending) return;
        const timer = setInterval(() => {
            // A missed check is retried on the next tick.
            void getUpiOrder(token, initialOrder.id).then(setOrder).catch(() => undefined);
            if (Date.now() - Date.parse(initialOrder.createdAt) > REPORT_AFTER_MS) setHasWaited(true);
        }, POLL_MS);
        return () => clearInterval(timer);
    }, [initialOrder, isPending, token]);

    const openUpiApp = () => {
        setError(null);
        void Linking.openURL(order.upiUri).catch(() =>
            setError("No UPI app opened. Scan the QR code from another phone instead.")
        );
    };

    const report = async () => {
        if (!token || isSending) return;
        setError(null);
        setIsSending(true);
        try {
            setOrder(await reportUpiPayment(token, order.id, utr));
        } catch (reportError) {
            setError(getUserFriendlyApiErrorMessage(reportError, "Couldn't send that. Please try again."));
        } finally {
            setIsSending(false);
        }
    };

    const renderBody = (close: () => void) => {
        if (order.status !== "pending" || order.reported) {
            const [title, body] = order.status === "paid"
                ? ["Payment received", "Your Gold Pass is active."]
                : order.status === "pending"
                    ? ["Thanks, we're checking it", "Your Gold Pass starts once we find your payment. You can close this."]
                    : ["Payment not found", "We couldn't find this payment. Contact support if you were charged."];
            return (
                <>
                    <Text accessibilityRole="header" style={styles.title}>{title}</Text>
                    <Text style={styles.note}>{body}</Text>
                    <TouchableOpacity accessibilityRole="button" style={styles.primary} onPress={close}>
                        <Text style={styles.primaryText}>Done</Text>
                    </TouchableOpacity>
                </>
            );
        }

        return (
            <>
                <Text accessibilityRole="header" style={styles.title}>Pay with UPI</Text>
                <Text style={styles.amount}>{amount}</Text>
                <Text style={styles.note}>
                    Pay this exact amount. The paise tell us the payment is yours.
                </Text>
                <TouchableOpacity accessibilityRole="button" style={styles.primary} onPress={openUpiApp}>
                    <Text style={styles.primaryText}>Open UPI app</Text>
                </TouchableOpacity>
                <View accessible accessibilityLabel={`UPI QR code for ${amount}`} style={styles.qr}>
                    <QRCode value={order.upiUri} size={168} />
                </View>
                {/* For paying on this same phone when its UPI app refuses the link. */}
                <Text selectable style={styles.note}>
                    Or pay to {/[?&]pa=([^&]+)/.exec(order.upiUri)?.[1]}
                </Text>
                {order.confirmsByItself ? (
                    <View style={styles.waiting}>
                        <ActivityIndicator size="small" color={colors.accent} />
                        <Text style={styles.note}>Waiting for your payment</Text>
                    </View>
                ) : null}
                {canReport ? (
                    <>
                        <Text style={styles.label}>
                            {order.confirmsByItself ? "Already paid? Enter" : "After you pay, enter"} the 12-digit UTR from your UPI app
                        </Text>
                        <TextInput
                            accessibilityLabel="UTR, 12 digits"
                            style={styles.input}
                            value={utr}
                            onChangeText={(value) => setUtr(value.replace(/\D/g, "").slice(0, 12))}
                            keyboardType="number-pad"
                            placeholder="12 digits"
                            placeholderTextColor={colors.textMuted}
                        />
                        <TouchableOpacity
                            accessibilityRole="button"
                            disabled={utr.length !== 12 || isSending}
                            style={[styles.secondary, (utr.length !== 12 || isSending) && styles.disabled]}
                            onPress={() => void report()}
                        >
                            <Text style={styles.secondaryText}>{isSending ? "Sending..." : "I have paid"}</Text>
                        </TouchableOpacity>
                    </>
                ) : null}
                {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
                <TouchableOpacity accessibilityRole="button" style={styles.close} onPress={close}>
                    <Text style={styles.note}>Close</Text>
                </TouchableOpacity>
            </>
        );
    };

    return (
        <SequencedBottomSheetModal
            visible
            avoidKeyboard
            // A stray tap must not lose the QR in the middle of paying.
            dismissOnBackdropPress={false}
            onClose={() => finish(order.status === "paid")}
            sheetStyle={styles.sheet}
        >
            {(close) => (
                <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
                    {renderBody(close)}
                </ScrollView>
            )}
        </SequencedBottomSheetModal>
    );
}

const styles = createThemedStyles((colors) => ({
    sheet: { maxHeight: "92%", borderTopLeftRadius: radii.large, borderTopRightRadius: radii.large, backgroundColor: colors.card },
    content: { padding: spacing.xl, gap: spacing.md },
    title: { color: colors.text, fontFamily: fonts.display, fontSize: 20, textAlign: "center" },
    amount: { color: colors.text, fontFamily: fonts.display, fontSize: 36, textAlign: "center" },
    note: { color: colors.textMuted, fontFamily: fonts.body, fontSize: 14, lineHeight: 20, textAlign: "center" },
    // White in both themes: a QR code needs the contrast to scan.
    qr: { alignSelf: "center", padding: spacing.md, borderRadius: radii.card, backgroundColor: "#FFFFFF" },
    waiting: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm },
    label: { color: colors.text, fontFamily: fonts.label, fontSize: 14, lineHeight: 20 },
    input: { minHeight: 48, paddingHorizontal: spacing.md, borderRadius: radii.button, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, color: colors.text, fontFamily: fonts.body, fontSize: 16 },
    primary: { minHeight: 48, alignItems: "center", justifyContent: "center", borderRadius: radii.button, backgroundColor: colors.accent },
    primaryText: { color: colors.onAccent, fontFamily: fonts.button, fontSize: 15 },
    secondary: { minHeight: 48, alignItems: "center", justifyContent: "center", borderRadius: radii.button, borderWidth: 1, borderColor: colors.accent },
    secondaryText: { color: colors.accent, fontFamily: fonts.button, fontSize: 15 },
    disabled: { opacity: 0.45 },
    error: { color: colors.danger, fontFamily: fonts.body, fontSize: 13, lineHeight: 18, textAlign: "center" },
    close: { minHeight: 44, alignItems: "center", justifyContent: "center" },
}));
