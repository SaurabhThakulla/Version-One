import { createThemedStyles } from "../../styling/theme";
import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { AD_UNIT_IDS, isAdUnitConfigured } from "../../config/ads";
import { getGoogleMobileAdsModule, isExpoGo } from "../../lib/googleMobileAds";
import { colors, fonts, radii } from "../../styling/theme";

type BannerAdCardProps = {
    enabled: boolean;
    unitId?: string;
};

export default function BannerAdCard({ enabled, unitId = AD_UNIT_IDS.banner }: BannerAdCardProps) {
    const [hasFailed, setHasFailed] = useState(false);
    const googleMobileAds = getGoogleMobileAdsModule();

    if (enabled && isExpoGo()) {
        return (
            <View style={styles.card}>
                <Text style={styles.label}>Sponsored · Expo preview</Text>
                <View style={styles.preview}>
                    <Text style={styles.previewTitle}>Banner ad</Text>
                    <Text style={styles.previewText}>Real AdMob content appears in a development or production build.</Text>
                </View>
            </View>
        );
    }

    function handleAdFailed(error: Error) {
        setHasFailed(true);
    }

    if (
        !enabled ||
        hasFailed ||
        !googleMobileAds ||
        !isAdUnitConfigured(unitId)
    ) {
        return null;
    }

    const BannerAd = googleMobileAds.BannerAd;

    return (
        <View style={styles.card}>
            <Text style={styles.label}>Sponsored</Text>
            <View style={styles.bannerWrap}>
                <BannerAd
                    unitId={unitId}
                    size={
                        googleMobileAds.BannerAdSize
                            .LARGE_ANCHORED_ADAPTIVE_BANNER
                    }
                    requestOptions={{ requestNonPersonalizedAdsOnly: true }}
                    onAdFailedToLoad={handleAdFailed}
                />
            </View>
        </View>
    );
}

const styles = createThemedStyles((colors) => ({
    card: {
        marginTop: 14,
        paddingTop: 8,
        paddingBottom: 4,
        borderRadius: radii.card,
        borderWidth: 1,
        borderColor: colors.homeCardBorder,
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
    preview: { minHeight: 64, paddingHorizontal: 16, alignItems: "center", justifyContent: "center", backgroundColor: colors.surfaceMuted },
    previewTitle: { color: colors.text, fontFamily: fonts.labelStrong, fontSize: 13 },
    previewText: { marginTop: 3, color: colors.textSecondary, fontFamily: fonts.body, fontSize: 10, textAlign: "center" },
}));
