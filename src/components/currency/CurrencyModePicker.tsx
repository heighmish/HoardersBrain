import { BadgeChip } from "@/components/Basic/Badge";
import { MODE_OPTIONS, type CurrencyMode } from "@/constants/currencySheet";
import { useTheme } from "@/stores/ThemeContext";
import React from "react";
import { View } from "react-native";

interface CurrencyModePickerProps {
  mode: CurrencyMode;
  onSelect: (mode: CurrencyMode) => void;
}

const CurrencyModePicker: React.FC<CurrencyModePickerProps> = ({
  mode,
  onSelect,
}) => {
  const theme = useTheme();

  return (
    <View
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        gap: theme.spacing.xs,
      }}
    >
      {MODE_OPTIONS.map((option) => {
        const selected = mode === option.id;
        return (
          <BadgeChip
            key={option.id}
            label={option.label}
            onPress={() => onSelect(option.id)}
            selected={selected}
            color={selected ? theme.colors.accent : theme.colors.border}
            testID={option.testID}
          />
        );
      })}
    </View>
  );
};

export default CurrencyModePicker;
