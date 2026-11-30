import { View } from "react-native";
import { BadgeChip } from "@/components/Basic/Badge";
import { Rarity, RarityArray } from "@/constants/databaseTypes";
import { rarityColors } from "@/constants/rarity";
import { useTheme } from "@/stores/ThemeContext";

interface RarityPickerProps {
  value: Rarity;
  onChange: (rarity: Rarity) => void;
  testIdPrefix: string;
}

const RarityPicker: React.FC<RarityPickerProps> = ({
  value,
  onChange,
  testIdPrefix,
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
      {RarityArray.map((rarity) => (
        <BadgeChip
          key={`${testIdPrefix}-${rarity}`}
          label={rarity}
          onPress={() => onChange(rarity)}
          selected={value === rarity}
          color={rarityColors[rarity]}
          testID={`${testIdPrefix}-${rarity}`}
        />
      ))}
    </View>
  );
};

export default RarityPicker;
