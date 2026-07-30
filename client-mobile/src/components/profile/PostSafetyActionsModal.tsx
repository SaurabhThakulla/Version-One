import React, { useState } from "react";
import { Modal, Pressable, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { createThemedStyles, fonts, radii } from "../../styling/theme";
import type { SafetyReportReason } from "../../api/safety";

type Step = "actions" | "report" | "block";
type SafetyTarget = "post" | "comment" | "user";
type Props = {
    visible: boolean;
    username: string;
    target?: SafetyTarget;
    onClose: () => void;
    onEdit?: () => void;
    onDelete?: () => void;
    onReport?: (reason: SafetyReportReason) => void;
    onBlock?: () => void;
};

export default function PostSafetyActionsModal({ visible, username, target = "post", onClose, onEdit, onDelete, onReport, onBlock }: Props) {
    const [step, setStep] = useState<Step>("actions");
    const close = () => { setStep("actions"); onClose(); };
    const targetLabel = target === "user" ? "user" : target;
    const title = step === "actions" ? `${targetLabel.charAt(0).toUpperCase()}${targetLabel.slice(1)} options` : step === "report" ? `Report ${targetLabel}` : `Block ${username}?`;
    const description = step === "actions"
        ? target === "user"
            ? `Choose an action for ${username}.`
            : `Choose an action for ${username}'s ${targetLabel}.`
        : step === "report"
            ? "Your report is private and will be reviewed by the moderation team."
            : "You will no longer see each other's posts, comments, profiles, or follows.";
    const finishReport = (reason: SafetyReportReason) => {
        if (!onReport) return;
        close();
        onReport(reason);
    };

    return <Modal animationType="fade" transparent visible={visible} statusBarTranslucent navigationBarTranslucent onRequestClose={close}>
        <Pressable style={styles.backdrop} onPress={close}>
            <Pressable style={styles.card} onPress={(event) => event.stopPropagation()}>
                <View style={styles.header}>
                    <View style={styles.titleWrap}><Text style={styles.title}>{title}</Text><Text style={styles.description}>{description}</Text></View>
                    <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close" style={styles.closeButton} onPress={close}><Ionicons name="close" size={21} color={styles.mutedIcon.color} /></TouchableOpacity>
                </View>
                {step === "actions" ? <View style={styles.actions}>
                    {onEdit ? <Action icon="create-outline" label={`Edit ${targetLabel}`} onPress={() => { close(); onEdit(); }} /> : null}
                    {onDelete ? <Action icon="trash-outline" label={`Delete ${targetLabel}`} destructive onPress={() => { close(); onDelete(); }} /> : null}
                    {onReport ? <Action icon="flag-outline" label={`Report ${targetLabel}`} onPress={() => setStep("report")} /> : null}
                    {onBlock ? <Action icon="ban-outline" label="Block user" destructive onPress={() => setStep("block")} /> : null}
                </View> : null}
                {step === "report" ? <View style={styles.actions}>
                    <Action icon="mail-unread-outline" label="Spam" onPress={() => finishReport("spam")} />
                    <Action icon="warning-outline" label="Harassment" onPress={() => finishReport("harassment")} />
                    <Action icon="ellipsis-horizontal-circle-outline" label="Other" onPress={() => finishReport("other")} />
                </View> : null}
                {step === "block" && onBlock ? <View style={styles.confirmActions}>
                    <TouchableOpacity style={styles.blockButton} onPress={() => { close(); onBlock(); }}><Text style={styles.blockText}>Block user</Text></TouchableOpacity>
                </View> : null}
            </Pressable>
        </Pressable>
    </Modal>;
}

function Action({ icon, label, destructive = false, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; destructive?: boolean; onPress: () => void }) {
    return <TouchableOpacity style={styles.action} activeOpacity={0.78} onPress={onPress}>
        <View style={[styles.actionIcon, destructive && styles.actionIconDestructive]}><Ionicons name={icon} size={19} color={destructive ? styles.destructiveText.color : styles.actionText.color} /></View>
        <Text style={[styles.actionText, destructive && styles.destructiveText]}>{label}</Text>
        <Ionicons name="chevron-forward" size={18} color={styles.mutedIcon.color} />
    </TouchableOpacity>;
}

const styles = createThemedStyles((colors) => ({
    backdrop: { flex: 1, justifyContent: "center", padding: 16, backgroundColor: "rgba(0,0,0,0.55)" },
    card: { width: "100%", maxWidth: 560, alignSelf: "center", padding: 18, paddingBottom: 22, gap: 18, borderRadius: radii.card, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.homeCardSurface },
    header: { flexDirection: "row", alignItems: "flex-start", gap: 12 }, titleWrap: { flex: 1, gap: 5 },
    title: { color: colors.text, fontFamily: fonts.heading, fontSize: 20 }, description: { color: colors.textSecondary, fontFamily: fonts.body, fontSize: 13, lineHeight: 19 },
    closeButton: { width: 36, height: 36, alignItems: "center", justifyContent: "center", borderRadius: 18, backgroundColor: colors.surfaceMuted }, mutedIcon: { color: colors.textSecondary },
    actions: { gap: 8 }, action: { minHeight: 56, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", gap: 12, borderRadius: radii.input, backgroundColor: colors.surfaceMuted },
    actionIcon: { width: 34, height: 34, alignItems: "center", justifyContent: "center", borderRadius: 17, backgroundColor: colors.accentSoft }, actionIconDestructive: { backgroundColor: colors.dangerSoft },
    actionText: { flex: 1, color: colors.text, fontFamily: fonts.labelStrong, fontSize: 14 }, destructiveText: { color: colors.danger },
    confirmActions: { alignItems: "flex-end" },
    blockButton: { minHeight: 48, minWidth: 132, paddingHorizontal: 18, alignItems: "center", justifyContent: "center", borderRadius: radii.input, backgroundColor: colors.danger }, blockText: { color: "#FFFFFF", fontFamily: fonts.labelStrong, fontSize: 14 },
}));
