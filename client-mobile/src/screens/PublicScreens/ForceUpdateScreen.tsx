import { useEffect, useState } from "react";
import {
    ActivityIndicator,
    BackHandler,
    Image,
    Linking,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Constants from "expo-constants";

import type { AppVersionCheckResult } from "../../api/appVersion";
import { styles } from "../../styling/Page/forceUpdateStyles";
import { colors } from "../../styling/theme";

const logo = require("../../../assets/logo.png");

const DEFAULT_MESSAGE = "A new version of Aurax Fit is required to continue.";

type Props = {
    result: AppVersionCheckResult | null;
};

/**
 * Rendered directly by App.tsx in place of the whole navigator - not a
 * Stack.Screen. There is deliberately no way out of this screen: the Android
 * hardware back button is swallowed, and it is the only thing App.tsx renders
 * while blocked, so there is nothing underneath to navigate to.
 */
export default function ForceUpdateScreen({ result }: Props) {
    const [isOpening, setIsOpening] = useState(false);
    const currentVersion = Constants.expoConfig?.version ?? "unknown";

    useEffect(() => {
        const subscription = BackHandler.addEventListener(
            "hardwareBackPress",
            () => true
        );
        return () => subscription.remove();
    }, []);

    const handleUpdate = async () => {
        const url = result?.updateUrl;
        if (!url || isOpening) return;

        setIsOpening(true);
        try {
            await Linking.openURL(url);
        } catch {
            // Nothing actionable client-side if the store app/URL can't open;
            // the button just stays enabled for another try.
        } finally {
            setIsOpening(false);
        }
    };

    return (
        <SafeAreaView style={styles.safe}>
            <View style={styles.content}>
                <Image source={logo} style={styles.logo} />
                <Text style={styles.title}>Update Required</Text>
                <Text style={styles.message}>
                    {result?.message ?? DEFAULT_MESSAGE}
                </Text>
                <Text style={styles.versionRow}>
                    Installed {currentVersion} · Requires {result?.minimumVersion ?? "a newer version"}
                </Text>

                <TouchableOpacity
                    accessibilityRole="button"
                    disabled={!result?.updateUrl || isOpening}
                    style={[
                        styles.primary,
                        (!result?.updateUrl || isOpening) && styles.primaryDisabled,
                    ]}
                    onPress={() => void handleUpdate()}
                >
                    {isOpening ? (
                        <ActivityIndicator color={colors.onAccent} />
                    ) : (
                        <Text style={styles.primaryText}>Update Now</Text>
                    )}
                </TouchableOpacity>
            </View>
        </SafeAreaView>
    );
}
