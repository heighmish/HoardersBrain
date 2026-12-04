import { BadgeChip, ChipGroup } from "@/components/Basic/Badge";
import { Rarity, RarityArray } from "@/constants/databaseTypes";
import { getRarityToken } from "@/constants/rarity";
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
    <ChipGroup>
      {RarityArray.map((rarity) => {
        const token = getRarityToken(rarity, theme.resolvedMode);
        return (
          <BadgeChip
            key={`${testIdPrefix}-${rarity}`}
            label={rarity}
            onPress={() => onChange(rarity)}
            selected={value === rarity}
            color={token.color}
            textColor={token.textColor}
            testID={`${testIdPrefix}-${rarity}`}
          />
        );
      })}
    </ChipGroup>
  );
};

export default RarityPicker;
