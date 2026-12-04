import { BadgeChip, ChipGroup } from "@/components/Basic/Badge";
import { MODE_OPTIONS, type CurrencyMode } from "@/constants/currencySheet";
import React from "react";

interface CurrencyModePickerProps {
  mode: CurrencyMode;
  onSelect: (mode: CurrencyMode) => void;
}

const CurrencyModePicker: React.FC<CurrencyModePickerProps> = ({
  mode,
  onSelect,
}) => (
  <ChipGroup accessibilityRole="radiogroup" accessibilityLabel="Currency mode">
    {MODE_OPTIONS.map((option) => {
      const selected = mode === option.id;
      return (
        <BadgeChip
          key={option.id}
          label={option.label}
          accessibilityRole="radio"
          onPress={() => onSelect(option.id)}
          selected={selected}
          testID={option.testID}
        />
      );
    })}
  </ChipGroup>
);

export default CurrencyModePicker;
