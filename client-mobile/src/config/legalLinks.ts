import { Linking } from "react-native";

export const LEGAL_LINKS = {
    privacyPolicy: "https://www.aurax.fit/privacy-policy",
    termsAndConditions: "https://www.aurax.fit/terms-and-conditions",
    accountDeletion: "https://aurax.fit/account-deletion",
} as const;

export const openLegalLink = (url: string) => {
    void Linking.openURL(url).catch((error) => {
    });
};
