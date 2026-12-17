import { ChipRadioGroup } from "@/components/Basic/Badge";
import { Disclosure } from "@/components/Basic/DisclosureSection";
import { resolveRarityToken } from "@/constants/rarity";
import type { RarityDefinition } from "@/db/schema";
import { useTheme } from "@/stores/ThemeContext";
import { testIDSlug, trimmedOrNull } from "@/utils/text";

interface RarityPickerProps {
  rarities: readonly RarityDefinition[];
  selectedRarityId: number | null;
  unmatchedRarityName?: string | null;
  onChange: (rarity: RarityDefinition | null) => void;
  testIdPrefix: string;
}

const UNMATCHED_RARITY_VALUE = "unmatched";

const RarityPicker: React.FC<RarityPickerProps> = ({
  rarities,
  selectedRarityId,
  unmatchedRarityName,
  onChange,
  testIdPrefix,
}) => {
  const theme = useTheme();
  const unmatchedName = trimmedOrNull(unmatchedRarityName);

  const options: {
    value: number | typeof UNMATCHED_RARITY_VALUE;
    label: string;
    color: string;
    textColor: string;
    testID: string;
  }[] = rarities.map((rarity) => {
    const token = resolveRarityToken(
      rarity.color,
      theme.resolvedMode,
      theme.colors,
    );
    return {
      value: rarity.rarity_id,
      label: rarity.name,
      color: token.color,
      textColor: token.textColor,
      testID: `${testIdPrefix}-${testIDSlug(rarity.name)}`,
    };
  });

  if (unmatchedName !== null) {
    const token = resolveRarityToken(
      "neutral",
      theme.resolvedMode,
      theme.colors,
    );
    options.push({
      value: UNMATCHED_RARITY_VALUE,
      label: unmatchedName,
      color: token.color,
      textColor: token.textColor,
      testID: `${testIdPrefix}-${testIDSlug(unmatchedName)}`,
    });
  }

  return (
    <ChipRadioGroup
      options={options}
      value={
        unmatchedName !== null ? UNMATCHED_RARITY_VALUE : selectedRarityId
      }
      onChange={(value) => {
        if (value === UNMATCHED_RARITY_VALUE) {
          onChange(null);
          return;
        }
        onChange(
          rarities.find((rarity) => rarity.rarity_id === value) ?? null,
        );
      }}
      onClear={() => onChange(null)}
      testIdPrefix={testIdPrefix}
    />
  );
};

interface RarityDisclosureProps {
  rarities: readonly RarityDefinition[];
  selectedRarityId: number | null;
  unmatchedRarityName?: string | null;
  onChange: (rarity: RarityDefinition | null) => void;
  isOpen: boolean;
  onToggle: () => void;
  rowTestID: string;
  testIdPrefix: string;
}

/** Rarity disclosure row plus its picker body. */
export const RarityDisclosure = ({
  rarities,
  selectedRarityId,
  unmatchedRarityName,
  onChange,
  isOpen,
  onToggle,
  rowTestID,
  testIdPrefix,
}: RarityDisclosureProps) => {
  const selectedRarity =
    selectedRarityId === null
      ? null
      : (rarities.find((rarity) => rarity.rarity_id === selectedRarityId) ??
        null);
  const unmatchedName = trimmedOrNull(unmatchedRarityName);

  return (
    <Disclosure
      label="Rarity"
      summary={selectedRarity?.name ?? unmatchedName ?? "None"}
      highlighted={selectedRarity !== null || unmatchedName !== null}
      isOpen={isOpen}
      onToggle={onToggle}
      testID={rowTestID}
    >
      <RarityPicker
        rarities={rarities}
        selectedRarityId={selectedRarityId}
        unmatchedRarityName={unmatchedRarityName}
        onChange={onChange}
        testIdPrefix={testIdPrefix}
      />
    </Disclosure>
  );
};
