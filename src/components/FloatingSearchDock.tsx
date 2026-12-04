import { Ionicons } from "@expo/vector-icons";
import type { ReactNode } from "react";
import type { LayoutChangeEvent, StyleProp, ViewStyle } from "react-native";
import { Pressable, StyleSheet, View } from "react-native";
import { KeyboardStickyView } from "react-native-keyboard-controller";
import Input from "@/components/Basic/Input";
import { layout, radius, spacing } from "@/constants/theme";
import { useTheme } from "@/stores/ThemeContext";

export const SEARCH_PILL_MIN_HEIGHT = layout.rowMin;

interface DockActionButtonProps {
  accessibilityLabel: string;
  testID: string;
  onPress: () => void;
  /** Contents of the button; the wrapper owns radius and press feedback. */
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}

/**
 * Floating dock action button (add FAB, sort toggle).
 * The outer Pressable carries an opaque background backing so list content
 * behind the dock cannot bleed through the child's pressed opacity.
 */
export const DockActionButton: React.FC<DockActionButtonProps> = ({
  accessibilityLabel,
  testID,
  onPress,
  style,
  children,
}) => {
  const theme = useTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      testID={testID}
      style={[
        styles.dockAction,
        {
          backgroundColor: theme.colors.background,
          boxShadow: theme.shadows.raised,
        },
      ]}
    >
      {({ pressed }) => (
        <View
          style={[
            styles.dockActionInner,
            style,
            { opacity: pressed ? theme.opacity.pressed : 1 },
          ]}
        >
          {children}
        </View>
      )}
    </Pressable>
  );
};

interface FloatingSearchDockProps {
  enabled: boolean;
  /** Keyboard offset so the dock clears the tab bar while a field is focused. */
  tabBarOffset: number;
  onHeightChange: (height: number) => void;
  placeholder: string;
  value: string;
  onChangeText: (value: string) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  searchTestID: string;
  showClear: boolean;
  clearTestID: string;
  onClear: () => void;
  /** Rendered inside the pill, between the search icon and the input. */
  leadingSlot?: ReactNode;
  /** Rendered above the search pill row. */
  topSlot?: ReactNode;
  /** Rendered beside the pill (e.g. add FAB or sort toggle). */
  trailingSlot?: ReactNode;
}

const FloatingSearchDock: React.FC<FloatingSearchDockProps> = ({
  enabled,
  tabBarOffset,
  onHeightChange,
  placeholder,
  value,
  onChangeText,
  onFocus,
  onBlur,
  searchTestID,
  showClear,
  clearTestID,
  onClear,
  leadingSlot,
  topSlot,
  trailingSlot,
}) => {
  const theme = useTheme();

  const handleLayout = (event: LayoutChangeEvent) => {
    const measured = Math.ceil(event.nativeEvent.layout.height);
    if (measured > 0) {
      onHeightChange(measured);
    }
  };

  return (
    <KeyboardStickyView
      enabled={enabled}
      pointerEvents="box-none"
      offset={{ closed: 0, opened: tabBarOffset }}
      onLayout={handleLayout}
      style={styles.dock}
    >
      {topSlot}
      <View pointerEvents="box-none" style={styles.row}>
        <View
          style={[
            styles.pill,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.borderControl,
              boxShadow: theme.shadows.raised,
            },
          ]}
        >
          <Ionicons
            name="search-outline"
            size={18}
            color={theme.colors.textMuted}
            accessible={false}
            importantForAccessibility="no"
          />
          {leadingSlot}
          <Input
            variant="bare"
            accessibilityRole="search"
            accessibilityLabel={placeholder}
            placeholder={placeholder}
            value={value}
            onChangeText={onChangeText}
            onFocus={onFocus}
            onBlur={onBlur}
            returnKeyType="search"
            testID={searchTestID}
            style={styles.input}
          />
          {showClear ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              onPress={onClear}
              hitSlop={13}
              style={({ pressed }) => ({
                opacity: pressed ? theme.opacity.pressed : 1,
              })}
              testID={clearTestID}
            >
              <Ionicons
                name="close-circle"
                size={18}
                color={theme.colors.textMuted}
              />
            </Pressable>
          ) : null}
        </View>
        {trailingSlot}
      </View>
    </KeyboardStickyView>
  );
};

const styles = StyleSheet.create({
  dock: {
    position: "absolute",
    left: spacing.sm,
    right: spacing.sm,
    bottom: spacing.md,
    // Yoga collapses the gap when only one child renders.
    gap: spacing.sm,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  pill: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    borderWidth: layout.hairline,
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    minHeight: SEARCH_PILL_MIN_HEIGHT,
  },
  input: {
    flex: 1,
    paddingVertical: spacing.xs,
  },
  dockAction: {
    borderRadius: radius.full,
  },
  dockActionInner: {
    borderRadius: radius.full,
  },
});

export default FloatingSearchDock;
