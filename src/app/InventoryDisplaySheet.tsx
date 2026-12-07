import {
  DisclosureCard,
  Section,
  SwitchRow,
} from "@/components/Basic/DisclosureSection";
import SheetContainer from "@/components/Basic/SheetContainer";
import { INVENTORY_COLUMNS } from "@/constants/inventoryColumns";
import {
  InventoryDisplayPrefs,
  useInventoryDisplay,
} from "@/stores/InventoryDisplayContext";
import { router } from "expo-router";
import React from "react";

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
      testID={`display-toggle-${key}`}
    />
  );

  return (
    <SheetContainer
      title="Inventory display"
      onClose={() => router.dismiss()}
      testID="inventory-display-sheet"
    >
      <Section label="Layout" gap="xs">
        <DisclosureCard background="background">
          {toggleRow("flatView", "Flat list", "Show all items in one list")}
        </DisclosureCard>
      </Section>

      <Section label="Columns" gap="xs">
        <DisclosureCard background="background" divided>
          {COLUMN_TOGGLES.map((column) => (
            <React.Fragment key={column.key}>
              {toggleRow(column.prefKey, column.label)}
            </React.Fragment>
          ))}
        </DisclosureCard>
      </Section>

      <Section label="Row details" gap="xs">
        <DisclosureCard background="background" divided>
          {toggleRow("showTags", "Tags")}
          {toggleRow("showRarity", "Rarity indicator")}
          {toggleRow(
            "showQuickUse",
            "Quick use (-1)",
            "Show -1 button on usable items",
          )}
        </DisclosureCard>
      </Section>
    </SheetContainer>
  );
};

export default InventoryDisplaySheet;
