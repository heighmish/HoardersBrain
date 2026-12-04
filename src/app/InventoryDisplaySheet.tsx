import {
  CardDivider,
  DisclosureCard,
  SectionLabel,
  SwitchRow,
} from "@/components/Basic/DisclosureSection";
import SheetContainer from "@/components/Basic/SheetContainer";
import { INVENTORY_COLUMNS } from "@/constants/inventoryColumns";
import { spacing } from "@/constants/theme";
import {
  InventoryDisplayPrefs,
  useInventoryDisplay,
} from "@/stores/InventoryDisplayContext";
import { router } from "expo-router";
import React from "react";
import { View } from "react-native";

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
      switchTestID={`display-toggle-${key}`}
    />
  );

  return (
    <SheetContainer
      title="Inventory display"
      onClose={() => router.dismiss()}
      testID="inventory-display-sheet"
    >
      <View style={{ gap: spacing.xs }}>
        <SectionLabel label="Layout" />
        <DisclosureCard background="background">
          {toggleRow("flatView", "Flat list", "Show all items in one list")}
        </DisclosureCard>
      </View>

      <View style={{ gap: spacing.xs }}>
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

      <View style={{ gap: spacing.xs }}>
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
    </SheetContainer>
  );
};

export default InventoryDisplaySheet;
