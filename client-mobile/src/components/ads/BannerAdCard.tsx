import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import {
    BannerAd,
    BannerAdSize,
} from "react-native-google-mobile-ads";

import { AD_UNIT_IDS, isAdUnitConfigured } from "../../config/ads";
import { colors, fonts, radii } from "../../styling/theme";

type BannerAdCardProps = {
    enabled: boolean;
};

export default function BannerAdCard({ enabled }: BannerAdCardProps) {
    const [hasFailed, setHasFailed] = useState(false);

    function handleAdFailed(error: Error) {
        console.warn("Banner ad failed to load:", error);
        setHasFailed(true);
    }

    if (
        !enabled ||
        hasFailed ||
        !isAdUnitConfigured(AD_UNIT_IDS.banner)
    ) {
        return null;
    }

    return (
        <View style={styles.card}>
            <Text style={styles.label}>Sponsored</Text>
            <View style={styles.bannerWrap}>
                <BannerAd
                    unitId={AD_UNIT_IDS.banner}
                    size={BannerAdSize.LARGE_ANCHORED_ADAPTIVE_BANNER}
                    requestOptions={{ requestNonPersonalizedAdsOnly: true }}
                    onAdFailedToLoad={handleAdFailed}
                />
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    card: {
        marginTop: 14,
        paddingTop: 8,
        paddingBottom: 4,
        borderRadius: radii.card,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
        overflow: "hidden",
    },
    label: {
        paddingHorizontal: 12,
        marginBottom: 6,
        color: colors.textMuted,
        fontFamily: fonts.label,
        fontSize: 9,
        textTransform: "uppercase",
        letterSpacing: 0.8,
    },
    bannerWrap: {
        width: "100%",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
    },
});
