import { Ionicons } from "@expo/vector-icons";
import { ReactNode } from "react";
import { LayoutChangeEvent, Pressable, View, ViewStyle } from "react-native";
import { KeyboardStickyView } from "react-native-keyboard-controller";
import Input from "@/components/Basic/Input";
import { useTheme } from "@/stores/ThemeContext";

export const SEARCH_PILL_MIN_HEIGHT = 48; // Floating search pill minimum touch height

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
  clearPressedOpacity?: number;
  /** Rendered inside the pill, between the search icon and the input. */
  leadingSlot?: ReactNode;
  /** Rendered above the pill; its presence switches the dock to a column. */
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
  clearPressedOpacity,
  leadingSlot,
  topSlot,
  trailingSlot,
}) => {
  const theme = useTheme();

  const hasTopSlot = topSlot != null;

  const rowStyle: ViewStyle = {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing.sm,
  };

  const handleLayout = (event: LayoutChangeEvent) => {
    const measured = Math.ceil(event.nativeEvent.layout.height);
    if (measured > 0) {
      onHeightChange(measured);
    }
  };

  const searchRow = (
    <>
      <View
        style={{
          flex: 1,
          flexDirection: "row",
          alignItems: "center",
          gap: theme.spacing.xs,
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.border,
          borderWidth: 1,
          borderRadius: theme.radius.full,
          paddingHorizontal: theme.spacing.md,
          minHeight: SEARCH_PILL_MIN_HEIGHT,
          boxShadow: theme.shadows.raised,
        }}
      >
        <Ionicons
          name="search-outline"
          size={18}
          color={theme.colors.textMuted}
        />
        {leadingSlot}
        <Input
          placeholder={placeholder}
          value={value}
          onChangeText={onChangeText}
          onFocus={onFocus}
          onBlur={onBlur}
          returnKeyType="search"
          testID={searchTestID}
          style={{
            flex: 1,
            borderWidth: 0,
            backgroundColor: "transparent",
            paddingHorizontal: 0,
            paddingVertical: theme.spacing.xs,
          }}
        />
        {showClear ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear search"
            onPress={onClear}
            hitSlop={8}
            style={({ pressed }) => ({
              opacity: pressed
                ? (clearPressedOpacity ?? theme.opacity.pressed)
                : 1,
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
    </>
  );

  return (
    <KeyboardStickyView
      enabled={enabled}
      pointerEvents="box-none"
      offset={{ closed: 0, opened: tabBarOffset }}
      onLayout={handleLayout}
      style={{
        position: "absolute",
        left: theme.spacing.sm,
        right: theme.spacing.sm,
        bottom: theme.spacing.md,
        gap: hasTopSlot ? theme.spacing.sm : 0,
      }}
    >
      {topSlot}
      {/* Always keep searchRow in a stable View so toggling topSlot never
          changes its wrapper element type (Fragment vs View) and drops focus. */}
      <View pointerEvents="box-none" style={rowStyle}>
        {searchRow}
      </View>
    </KeyboardStickyView>
  );
};

export default FloatingSearchDock;
