import { NativeModule, requireOptionalNativeModule } from "expo-modules-core";

export type StoryTargetId = "instagram" | "facebook";

export class AuraStoryShareNativeModule extends NativeModule {
    getAvailableTargetsAsync!: () => Promise<StoryTargetId[]>;
    shareStickerAsync!: (
        target: StoryTargetId,
        fileUri: string,
        appId: string | null,
        topColor: string,
        bottomColor: string
    ) => Promise<boolean>;
}

// Null on iOS and on builds made before the module existed.
export default requireOptionalNativeModule<AuraStoryShareNativeModule>(
    "AuraStoryShare"
);
