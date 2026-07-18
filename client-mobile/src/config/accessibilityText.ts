import { Text, TextInput } from "react-native";

type ComponentWithDefaults = {
    defaultProps?: Record<string, unknown>;
};

const applyAccessibleScaleDefaults = (component: ComponentWithDefaults) => {
    component.defaultProps = {
        ...component.defaultProps,
        maxFontSizeMultiplier: 1.2,
    };
};

// Keep Android's system font scaling enabled while preventing extreme scaling
// from destroying compact navigation, card, and form layouts.
applyAccessibleScaleDefaults(Text as unknown as ComponentWithDefaults);
applyAccessibleScaleDefaults(TextInput as unknown as ComponentWithDefaults);
