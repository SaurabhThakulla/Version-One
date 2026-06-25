import { createThemedStyles } from "../../styling/theme";
import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { AD_UNIT_IDS, isAdUnitConfigured } from "../../config/ads";
import { getGoogleMobileAdsModule } from "../../lib/googleMobileAds";
import { colors, fonts, radii } from "../../styling/theme";

type BannerAdCardProps = {
    enabled: boolean;
};

export default function BannerAdCard({ enabled }: BannerAdCardProps) {
    const [hasFailed, setHasFailed] = useState(false);
    const googleMobileAds = getGoogleMobileAdsModule();

    function handleAdFailed(error: Error) {
        console.warn("Banner ad failed to load:", error);
        setHasFailed(true);
    }

    if (
        !enabled ||
        hasFailed ||
        !googleMobileAds ||
        !isAdUnitConfigured(AD_UNIT_IDS.banner)
    ) {
        return null;
    }

    const BannerAd = googleMobileAds.BannerAd;

    return (
        <View style={styles.card}>
            <Text style={styles.label}>Sponsored</Text>
            <View style={styles.bannerWrap}>
                <BannerAd
                    unitId={AD_UNIT_IDS.banner}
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
}));
