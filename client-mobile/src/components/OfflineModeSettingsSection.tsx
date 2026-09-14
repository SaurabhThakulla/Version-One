import React, { useEffect, useState } from "react";
import { onlineManager } from "@tanstack/react-query";
import { ActivityIndicator, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import {
    isOfflineSyncRunning,
    requestOfflineWorkoutSync,
    subscribeOfflineSyncRunning,
} from "../db/offlineWorkout";
import { useOfflineQueueQuery, type PendingSyncItem } from "../hooks/queries/useOfflineQueueQuery";
import { styles } from "../styling/Page/profileStyles";
import { colors } from "../styling/theme";

/**
 * What the device is still holding on to.
 *
 * Everything is saved locally first and uploaded afterwards, which is what
 * makes the app work without a connection — but it also means a workout or a
 * meal can sit on the phone for a while, and until now nothing said so. A toast
 * at sync time was the only account of it, and it was gone in seconds.
 */
export default function OfflineModeSettingsSection() {
    const [isOnline, setIsOnline] = useState(() => onlineManager.isOnline());
    const [isSyncing, setIsSyncing] = useState(isOfflineSyncRunning);
    const [unavailableMessage, setUnavailableMessage] = useState<string | null>(null);
    const queueQuery = useOfflineQueueQuery();
    const pendingItems = queueQuery.data ?? [];

    useEffect(() => onlineManager.subscribe(setIsOnline), []);
    useEffect(() => subscribeOfflineSyncRunning((running) => {
        setIsSyncing(running);
        if (running) {
            setUnavailableMessage(null);
        }
    }), []);

    const handleSyncNow = () => {
        // Refetching here would only race the upload it just asked for and
        // redraw the same list. The run reports itself instead, and empties the
        // queue's own cache when it settles.
        const requested = requestOfflineWorkoutSync();

        setUnavailableMessage(
            requested
                ? null
                : "Uploads are not running yet. Nothing is lost — this will go out on its own."
        );
    };

    const statusSubtitle = !isOnline
        ? "No connection. Anything you log is saved here and sent when you are back online."
        : isSyncing
            ? "Uploading…"
            : unavailableMessage
                ? unavailableMessage
                // Silence would read as "nothing waiting", which is a claim this
                // cannot make when the queue is what failed to open.
                : queueQuery.isError
                    ? "Could not check what is waiting to upload."
                    : pendingItems.length === 0
                        ? "Everything is saved to your account."
                        : pendingItems.length === 1
                            ? "1 item is waiting to upload."
                            : `${pendingItems.length} items are waiting to upload.`;

    return (
        <>
            <Text style={styles.settingsSectionTitle}>Offline mode</Text>

            <View style={styles.settingsAction}>
                <View style={styles.settingsActionIcon}>
                    <Ionicons
                        name={isOnline ? "cloud-done-outline" : "cloud-offline-outline"}
                        size={22}
                        color={pendingItems.length > 0 ? colors.accent : colors.text}
                    />
                </View>
                <View style={styles.settingsActionCopy}>
                    <Text style={styles.settingsActionTitle}>
                        {isOnline ? "Online" : "Offline"}
                    </Text>
                    <Text style={styles.settingsActionSubtitle}>{statusSubtitle}</Text>

                    {/* Nothing is lost either way — the queue goes out on its own
                        when the connection returns. This is for the moment you
                        would rather not wait for that. */}
                    {isOnline && !isSyncing && pendingItems.length > 0 ? (
                        <TouchableOpacity
                            accessibilityRole="button"
                            accessibilityLabel="Sync waiting items now"
                            onPress={handleSyncNow}
                        >
                            <Text style={styles.settingsTestAction}>Sync now</Text>
                        </TouchableOpacity>
                    ) : null}
                </View>
                {queueQuery.isLoading || isSyncing ? (
                    <ActivityIndicator color={colors.accent} size="small" />
                ) : null}
            </View>

            {pendingItems.map((item: PendingSyncItem) => (
                <View key={`${item.kind}-${item.id}`} style={styles.settingsAction}>
                    <View style={styles.settingsActionIcon}>
                        <Ionicons
                            name={
                                item.kind === "workout"
                                    ? "barbell-outline"
                                    : item.kind === "activity"
                                        ? "map-outline"
                                        : "restaurant-outline"
                            }
                            size={20}
                            color={colors.textSecondary}
                        />
                    </View>
                    <View style={styles.settingsActionCopy}>
                        <Text style={styles.settingsActionTitle}>{item.title}</Text>
                        <Text style={styles.settingsActionSubtitle}>
                            {[
                                item.detail,
                                // An item that has failed before is described as
                                // retrying rather than waiting: "waiting" reads
                                // as "not attempted yet", which stops being true
                                // the first time an upload comes back an error.
                                (item.attemptCount ?? 0) > 0
                                    ? "Retrying"
                                    : "Waiting to upload",
                            ]
                                .filter(Boolean)
                                .join(" • ")}
                        </Text>
                    </View>
                    <Ionicons name="time-outline" size={18} color={colors.textMuted} />
                </View>
            ))}
        </>
    );
}
