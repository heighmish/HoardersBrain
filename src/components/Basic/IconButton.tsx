import { layout } from "@/constants/theme";
import { useTheme } from "@/stores/ThemeContext";
import type { ReactNode } from "react";
import type { Insets, StyleProp, ViewStyle } from "react-native";
import { Pressable, StyleSheet } from "react-native";

interface IconButtonProps {
  accessibilityLabel: string;
  onPress: () => void;
  testID?: string;
  disabled?: boolean;
  hitSlop?: Insets | number;
  selected?: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}

/**
 * Accessible icon-only control with a minimum touch target. Callers own the
 * icon color and any layout extras through `style`.
 */
export const IconButton = ({
  accessibilityLabel,
  onPress,
  testID,
  disabled,
  hitSlop,
  selected,
  style,
  children,
}: IconButtonProps) => {
  const theme = useTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: disabled ? true : undefined, selected }}
      disabled={disabled}
      hitSlop={hitSlop}
      testID={testID}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        style,
        {
          opacity: disabled
            ? theme.opacity.disabled
            : pressed
              ? theme.opacity.pressed
              : 1,
        },
      ]}
    >
      {children}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  button: {
    minWidth: layout.touchMin,
    minHeight: layout.touchMin,
    alignItems: "center",
    justifyContent: "center",
  },
});

export default IconButton;
