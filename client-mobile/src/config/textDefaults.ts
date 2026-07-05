import { Text, TextInput } from "react-native";

type FontScalingDefaults = {
    allowFontScaling?: boolean;
    maxFontSizeMultiplier?: number;
};

type FontScalingComponent = {
    defaultProps?: FontScalingDefaults;
};

function disableUnexpectedFontScaling(Component: FontScalingComponent) {
    Component.defaultProps = {
        ...Component.defaultProps,
        allowFontScaling: false,
        maxFontSizeMultiplier: 1,
    };
}

disableUnexpectedFontScaling(Text as unknown as FontScalingComponent);
disableUnexpectedFontScaling(TextInput as unknown as FontScalingComponent);
