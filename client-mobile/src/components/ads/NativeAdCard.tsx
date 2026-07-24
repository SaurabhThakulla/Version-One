import { createThemedStyles } from "../../styling/theme";
import React, { useEffect, useState } from "react";
import {
    ActivityIndicator,
    Image,
    StyleSheet,
    Text,
    View,
} from "react-native";
import type { NativeAd } from "react-native-google-mobile-ads";

import { AD_UNIT_IDS, isAdUnitConfigured } from "../../config/ads";
import { getGoogleMobileAdsModule, isExpoGo } from "../../lib/googleMobileAds";
import { colors, fonts, radii } from "../../styling/theme";

type NativeAdCardProps = {
    enabled: boolean;
};

export default function NativeAdCard({ enabled }: NativeAdCardProps) {
    const [nativeAd, setNativeAd] = useState<NativeAd | null>(null);
    const [isLoading, setIsLoading] = useState(enabled);

    useEffect(function loadNativeAd() {
        let active = true;
        let loadedAd: NativeAd | null = null;
        const googleMobileAds = getGoogleMobileAdsModule();

        if (
            !enabled ||
            !googleMobileAds ||
            !isAdUnitConfigured(AD_UNIT_IDS.native)
        ) {
            setNativeAd(null);
            setIsLoading(false);
            return;
        }

        setNativeAd(null);
        setIsLoading(true);

        googleMobileAds.NativeAd.createForAdRequest(AD_UNIT_IDS.native, {
            requestNonPersonalizedAdsOnly: true,
        })
            .then(function handleLoaded(ad) {
                if (!active) {
                    ad.destroy();
                    return;
                }

                loadedAd = ad;
                setNativeAd(ad);
                setIsLoading(false);
            })
            .catch(function handleError(error) {
                setIsLoading(false);
            });

        return function cleanupNativeAd() {
            active = false;
            loadedAd?.destroy();
        };
    }, [enabled]);

    if (!enabled) {
        return null;
    }

    if (isExpoGo()) {
        return (
            <View style={styles.card}>
                <View style={styles.header}>
                    <View style={styles.iconFallback}><Text style={styles.iconFallbackText}>AD</Text></View>
                    <View style={styles.headerCopy}>
                        <Text style={styles.headline}>Feed ad preview</Text>
                        <Text style={styles.advertiser}>Expo Go placement preview</Text>
                    </View>
                    <Text style={styles.adBadge}>Ad</Text>
                </View>
                <Text style={styles.body}>Real sponsored content appears here in a development or production build.</Text>
                <Text style={styles.callToAction}>Learn more</Text>
            </View>
        );
    }

    if (isLoading) {
        return (
            <View style={styles.loadingCard}>
                <ActivityIndicator size="small" color={colors.accent} />
            </View>
        );
    }

    if (!nativeAd) {
        return null;
    }

    const googleMobileAds = getGoogleMobileAdsModule();

    if (!googleMobileAds) {
        return null;
    }

    const NativeAdView = googleMobileAds.NativeAdView;
    const NativeAsset = googleMobileAds.NativeAsset;
    const NativeAssetType = googleMobileAds.NativeAssetType;

    return (
        <NativeAdView nativeAd={nativeAd} style={styles.card}>
            <View style={styles.header}>
                {nativeAd.icon ? (
                    <NativeAsset assetType={NativeAssetType.ICON}>
                        <Image
                            source={{ uri: nativeAd.icon.url }}
                            style={styles.icon}
                        />
                    </NativeAsset>
                ) : (
                    <View style={styles.iconFallback}>
                        <Text style={styles.iconFallbackText}>AD</Text>
                    </View>
                )}

                <View style={styles.headerCopy}>
                    <NativeAsset assetType={NativeAssetType.HEADLINE}>
                        <Text style={styles.headline} numberOfLines={2}>
                            {nativeAd.headline}
                        </Text>
                    </NativeAsset>

                    {nativeAd.advertiser ? (
                        <NativeAsset assetType={NativeAssetType.ADVERTISER}>
                            <Text style={styles.advertiser} numberOfLines={1}>
                                {nativeAd.advertiser}
                            </Text>
                        </NativeAsset>
                    ) : (
                        <Text style={styles.advertiser}>Sponsored</Text>
                    )}
                </View>

                <Text style={styles.adBadge}>Ad</Text>
            </View>

            {nativeAd.body ? (
                <NativeAsset assetType={NativeAssetType.BODY}>
                    <Text style={styles.body} numberOfLines={3}>
                        {nativeAd.body}
                    </Text>
                </NativeAsset>
            ) : null}

            {nativeAd.callToAction ? (
                <NativeAsset assetType={NativeAssetType.CALL_TO_ACTION}>
                    <Text style={styles.callToAction} numberOfLines={1} ellipsizeMode="tail">
                        {nativeAd.callToAction}
                    </Text>
                </NativeAsset>
            ) : null}
        </NativeAdView>
    );
}

const styles = createThemedStyles((colors) => ({
    loadingCard: {
        minHeight: 92,
        borderRadius: radii.card,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
        alignItems: "center",
        justifyContent: "center",
    },
    card: {
        padding: 16,
        borderRadius: radii.card,
        borderWidth: 1,
        borderColor: colors.accentBorder,
        backgroundColor: colors.card,
        overflow: "hidden",
    },
    header: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
    },
    icon: {
        width: 44,
        height: 44,
        borderRadius: 12,
    },
    iconFallback: {
        width: 44,
        height: 44,
        borderRadius: 12,
        backgroundColor: colors.accentSoft,
        alignItems: "center",
        justifyContent: "center",
    },
    iconFallbackText: {
        color: colors.accent,
        fontFamily: fonts.labelStrong,
        fontSize: 11,
    },
    headerCopy: {
        flex: 1,
        minWidth: 0,
    },
    headline: {
        color: colors.text,
        fontFamily: fonts.heading,
        fontSize: 15,
        lineHeight: 20,
    },
    advertiser: {
        marginTop: 3,
        color: colors.textTertiary,
        fontFamily: fonts.body,
        fontSize: 11,
    },
    adBadge: {
        flexShrink: 0,
        paddingHorizontal: 7,
        paddingVertical: 4,
        borderRadius: 6,
        color: colors.onAccent,
        backgroundColor: colors.accent,
        fontFamily: fonts.labelStrong,
        fontSize: 9,
        fontWeight: "800",
        overflow: "hidden",
    },
    body: {
        marginTop: 12,
        color: colors.textSecondary,
        fontFamily: fonts.body,
        fontSize: 12,
        lineHeight: 18,
    },
    callToAction: {
        marginTop: 14,
        minHeight: 38,
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: radii.button,
        color: colors.onAccent,
        backgroundColor: colors.accent,
        fontFamily: fonts.button,
        fontSize: 12,
        fontWeight: "800",
        textAlign: "center",
        overflow: "hidden",
    },
}));
