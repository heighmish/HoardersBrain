import { Disclosure } from "@/components/Basic/DisclosureSection";
import CoinInput from "@/components/CoinInput";
import type { CoinDenomination, CurrencySystem } from "@/utils/currency";
import { formatItemValueSummary } from "@/utils/itemDraft";

interface ItemValueDisclosureProps {
  valueText: string;
  valueCurrency: CoinDenomination;
  onChangeValueText: (value: string) => void;
  onChangeValueCurrency: (value: CoinDenomination) => void;
  system: CurrencySystem;
  isOpen: boolean;
  onToggle: () => void;
}

/** Value disclosure row plus its coin input body, shared by both item forms. */
export const ItemValueDisclosure = ({
  valueText,
  valueCurrency,
  onChangeValueText,
  onChangeValueCurrency,
  system,
  isOpen,
  onToggle,
}: ItemValueDisclosureProps) => {
  const { summary, highlighted } = formatItemValueSummary(
    valueText,
    valueCurrency,
  );

  return (
    <Disclosure
      label="Value"
      summary={summary}
      highlighted={highlighted}
      isOpen={isOpen}
      onToggle={onToggle}
      testID="item-value-row"
    >
      <CoinInput
        amountText={valueText}
        onChangeAmountText={onChangeValueText}
        currency={valueCurrency}
        onChangeCurrency={onChangeValueCurrency}
        system={system}
        placeholder="Value"
        testIdPrefix="item-value"
      />
    </Disclosure>
  );
};
