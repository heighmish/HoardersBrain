import {
  CardDivider,
  DisclosureCard,
  SectionLabel,
  SwitchRow,
} from "@/components/Basic/DisclosureSection";
import ThemedText from "@/components/Basic/ThemedText";
import { INVENTORY_COLUMNS } from "@/constants/inventoryColumns";
import {
  InventoryDisplayPrefs,
  useInventoryDisplay,
} from "@/stores/InventoryDisplayContext";
import { useTheme } from "@/stores/ThemeContext";
import React from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const COLUMN_TOGGLES = INVENTORY_COLUMNS.flatMap((column) =>
  column.prefKey === null
    ? []
    : [
        {
          key: column.key,
          prefKey: column.prefKey,
          label: column.settingsLabel,
        },
      ],
);

const InventoryDisplaySheet = () => {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { prefs, setPref } = useInventoryDisplay();

  const toggleRow = (
    key: keyof InventoryDisplayPrefs,
    label: string,
    subtitle?: string,
  ) => (
    <SwitchRow
      label={label}
      description={subtitle}
      value={prefs[key]}
      onValueChange={(value) => setPref(key, value)}
      // The row is the single accessible switch control: hiding the native
      // control avoids VoiceOver announcing a duplicate element.
      switchAccessible={false}
      switchTestID={`display-toggle-${key}`}
    />
  );

  return (
    <ScrollView
      style={{ backgroundColor: theme.colors.surface }}
      contentContainerStyle={{
        padding: theme.spacing.md,
        paddingBottom: insets.bottom + theme.spacing.lg,
        gap: theme.spacing.md,
      }}
      testID="inventory-display-sheet"
    >
      <ThemedText variant="headline">Inventory display</ThemedText>

      <View style={{ gap: theme.spacing.xs }}>
        <SectionLabel label="Layout" />
        <DisclosureCard background="background">
          {toggleRow("flatView", "Flat list", "Show all items in one list")}
        </DisclosureCard>
      </View>

      <View style={{ gap: theme.spacing.xs }}>
        <SectionLabel label="Columns" />
        <DisclosureCard background="background">
          {COLUMN_TOGGLES.map((column, index) => (
            <React.Fragment key={column.key}>
              {index > 0 ? <CardDivider /> : null}
              {toggleRow(column.prefKey, column.label)}
            </React.Fragment>
          ))}
        </DisclosureCard>
      </View>

      <View style={{ gap: theme.spacing.xs }}>
        <SectionLabel label="Row details" />
        <DisclosureCard background="background">
          {toggleRow("showTags", "Tags")}
          <CardDivider />
          {toggleRow("showRarity", "Rarity indicator")}
          <CardDivider />
          {toggleRow(
            "showQuickUse",
            "Quick use (-1)",
            "Show -1 button on usable items",
          )}
        </DisclosureCard>
      </View>
    </ScrollView>
  );
};

export default InventoryDisplaySheet;
