import { ChipRadioGroup } from "@/components/Basic/Badge";
import { Disclosure } from "@/components/Basic/DisclosureSection";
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
    <ChipRadioGroup
      options={RarityArray.map((rarity) => {
        const token = getRarityToken(rarity, theme.resolvedMode);
        return {
          value: rarity,
          label: rarity,
          color: token.color,
          textColor: token.textColor,
        };
      })}
      value={value}
      onChange={onChange}
      testIdPrefix={testIdPrefix}
    />
  );
};

interface RarityDisclosureProps extends RarityPickerProps {
  isOpen: boolean;
  onToggle: () => void;
  rowTestID: string;
}

/** Rarity disclosure row plus its picker body. */
export const RarityDisclosure = ({
  value,
  onChange,
  isOpen,
  onToggle,
  rowTestID,
  testIdPrefix,
}: RarityDisclosureProps) => (
  <Disclosure
    label="Rarity"
    summary={value}
    highlighted={value !== "Common"}
    isOpen={isOpen}
    onToggle={onToggle}
    testID={rowTestID}
  >
    <RarityPicker
      value={value}
      onChange={onChange}
      testIdPrefix={testIdPrefix}
    />
  </Disclosure>
);

export default RarityPicker;
