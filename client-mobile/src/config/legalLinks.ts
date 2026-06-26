import { Linking } from "react-native";

export const LEGAL_LINKS = {
    privacyPolicy: "https://www.aurax.fit/privacy-policy",
    termsAndConditions: "https://www.aurax.fit/terms-and-conditions",
} as const;

export const openLegalLink = (url: string) => {
    void Linking.openURL(url).catch((error) => {
        console.warn("Could not open legal link", error);
    });
};
