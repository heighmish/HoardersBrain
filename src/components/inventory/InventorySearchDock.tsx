import Chip from "@/components/Basic/Chip";
import FloatingSearchDock, {
  SEARCH_PILL_MIN_HEIGHT,
} from "@/components/FloatingSearchDock";
import type {
  ActiveTagChip,
  TagFilterChip,
} from "@/components/inventory/types";
import type {
  InventoryUiAction,
  InventoryUiState,
} from "@/hooks/useInventoryUiState";
import { useTheme } from "@/stores/ThemeContext";
import { AntDesign } from "@expo/vector-icons";
import { router } from "expo-router";
import type { Dispatch } from "react";
import { Pressable, ScrollView, View } from "react-native";

const FAB_SIZE = SEARCH_PILL_MIN_HEIGHT;

interface InventorySearchDockProps {
  enabled: boolean;
  tabBarHeight: number;
  onHeightChange: (height: number) => void;
  ui: InventoryUiState;
  dispatch: Dispatch<InventoryUiAction>;
  hasSearchInput: boolean;
  activeTagChips: ActiveTagChip[];
  tagFilterChips: TagFilterChip[];
}

const InventorySearchDock: React.FC<InventorySearchDockProps> = ({
  enabled,
  tabBarHeight,
  onHeightChange,
  ui,
  dispatch,
  hasSearchInput,
  activeTagChips,
  tagFilterChips,
}) => {
  const theme = useTheme();

  const singleActiveTagChip =
    !ui.focused && activeTagChips.length === 1 ? activeTagChips[0] : undefined;

  const renderActiveTagChip = (
    chip: ActiveTagChip,
    index: number,
    compact: boolean,
  ) => (
    <Chip
      key={chip.token}
      label={chip.label}
      removable
      compact={compact}
      accessibilityLabel={`Remove ${chip.label} filter`}
      onPress={() => dispatch({ type: "REMOVE_TAG", tag: chip.token })}
      testID={
        index === 0
          ? "active-tag-filter-chip"
          : `active-tag-filter-chip-${index}`
      }
    />
  );

  return (
    <FloatingSearchDock
      enabled={enabled}
      tabBarOffset={tabBarHeight}
      onHeightChange={onHeightChange}
      placeholder={
        activeTagChips.length > 0 ? "Filter..." : "Search items or tags"
      }
      value={ui.query}
      onChangeText={(query) => dispatch({ type: "SET_QUERY", query })}
      onFocus={() => dispatch({ type: "SET_FOCUSED", focused: true })}
      onBlur={() => dispatch({ type: "SET_FOCUSED", focused: false })}
      searchTestID="inventory-search-input"
      showClear={hasSearchInput}
      clearTestID="inventory-search-clear"
      clearPressedOpacity={0.6}
      onClear={() => dispatch({ type: "CLEAR_ALL" })}
      leadingSlot={
        singleActiveTagChip !== undefined
          ? renderActiveTagChip(singleActiveTagChip, 0, true)
          : null
      }
      topSlot={
        ui.focused ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="always"
            contentContainerStyle={{
              gap: theme.spacing.xs,
              paddingHorizontal: theme.spacing.xs,
            }}
          >
            {tagFilterChips.map((chip) => (
              <Chip
                key={chip.key}
                label={chip.label}
                selected={activeTagChips.some(
                  (active) => active.token === chip.value,
                )}
                elevated
                onPress={() =>
                  dispatch({ type: "TOGGLE_TAG", tag: chip.value })
                }
                testID={chip.testID}
              />
            ))}
          </ScrollView>
        ) : activeTagChips.length > 1 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="always"
            contentContainerStyle={{
              gap: theme.spacing.xs,
              paddingHorizontal: theme.spacing.xs,
            }}
          >
            {activeTagChips.map((chip, index) =>
              renderActiveTagChip(chip, index, false),
            )}
          </ScrollView>
        ) : null
      }
      trailingSlot={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add Item"
          testID="fab-add-item"
          onPress={() => {
            router.push("/CreateItemForm");
          }}
          style={{
            width: FAB_SIZE,
            height: FAB_SIZE,
            borderRadius: theme.radius.full,
            backgroundColor: theme.colors.background,
            boxShadow: theme.shadows.raised,
          }}
        >
          {({ pressed }) => (
            <View
              style={{
                flex: 1,
                borderRadius: theme.radius.full,
                backgroundColor: theme.colors.accent,
                alignItems: "center",
                justifyContent: "center",
                opacity: pressed ? theme.opacity.pressed : 1,
              }}
            >
              <AntDesign
                name="plus"
                size={theme.layout.icon.lg}
                color={theme.colors.accentText}
              />
            </View>
          )}
        </Pressable>
      }
    />
  );
};

export default InventorySearchDock;
