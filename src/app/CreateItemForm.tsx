import AppHeader from "@/components/Basic/AppHeader";
import { BadgeChip } from "@/components/Basic/Badge";
import Button from "@/components/Basic/Button";
import {
  CardDivider,
  DisclosureCard,
  DisclosureRow,
  SectionLabel,
  SwitchRow,
} from "@/components/Basic/DisclosureSection";
import FormFooter, { FORM_FOOTER_OFFSET } from "@/components/Basic/FormFooter";
import CoinInput from "@/components/CoinInput";
import Input from "@/components/Basic/Input";
import ItemQuantityWeightRow from "@/components/ItemQuantityWeightRow";
import ThemedText from "@/components/Basic/ThemedText";
import PursePreview from "@/components/PursePreview";
import RarityPicker from "@/components/RarityPicker";
import TagPicker from "@/components/TagPicker";
import { useDatabase } from "@/db/DatabaseProvider";
import { createItem, ItemAcquisition } from "@/db/repositories";
import { Item } from "@/db/schema";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { useCharacter } from "@/hooks/useCharacter";
import { useCharacterContainers } from "@/hooks/useCharacterContainers";
import { useCharacterTags } from "@/hooks/useCharacterTags";
import { useSelectedCharacter } from "@/stores/CharacterContext";
import { useTheme } from "@/stores/ThemeContext";
import {
  amountToCopper,
  CoinDenomination,
  formatPurseSummary,
  toCoinPurse,
} from "@/utils/currency";
import { returnToInventory } from "@/utils/navigation";
import {
  NonNegativeNumber,
  parseClampedPositiveInt,
  parseNonNegative,
  parseOptionalNonNegative,
  ZERO,
} from "@/utils/numbers";
import { parseIdParam } from "@/utils/params";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Keyboard, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";

type ItemInput = Omit<
  Item,
  | "item_id"
  | "storage_location_id"
  | "weight"
  | "value"
  | "value_currency"
  | "deleted_at"
>;

type AcquisitionChoice = "none" | "looted" | "found" | "bought";

type ExpandedSection = "value" | "acquisition" | "rarity" | null;

const ACQUISITION_OPTIONS: readonly {
  id: AcquisitionChoice;
  label: string;
}[] = [
  { id: "none", label: "None" },
  { id: "looted", label: "Looted" },
  { id: "found", label: "Found" },
  { id: "bought", label: "Bought" },
];

const CreateItemForm = () => {
  const character = useSelectedCharacter();
  const { storageId } = useLocalSearchParams<{ storageId?: string }>();

  return (
    <ItemFormBody
      key={character.id}
      characterId={character.id}
      storageId={parseIdParam(storageId) ?? undefined}
    />
  );
};

interface ItemFormBodyProps {
  characterId: number;
  storageId?: number;
}

const ItemFormBody = ({ characterId, storageId }: ItemFormBodyProps) => {
  const theme = useTheme();
  const db = useDatabase();

  const [itemInput, setItemInput] = useState<ItemInput>({
    name: "",
    description: null,
    rarity: "Common",
    character_id: characterId,
    properties: null,
    quantity: 1,
  });
  const [weightText, setWeightText] = useState("1");
  const [quantityText, setQuantityText] = useState("1");
  const [valueText, setValueText] = useState("");
  const [valueCurrency, setValueCurrency] = useState<CoinDenomination>("gp");
  const [selectedTagIds, setSelectedTagIds] = useState<number[]>([]);
  const [selectedContainerId, setSelectedContainerId] = useState<number | null>(
    storageId ?? null,
  );
  const [expanded, setExpanded] = useState<ExpandedSection>(null);

  const [acquisitionKind, setAcquisitionKind] =
    useState<AcquisitionChoice>("none");
  const [paidAmountText, setPaidAmountText] = useState("");
  const [paidCurrency, setPaidCurrency] = useState<CoinDenomination>("gp");
  const [shouldDeductFromPurse, setShouldDeductFromPurse] = useState(true);
  const [acquisitionNote, setAcquisitionNote] = useState("");

  const action = useAsyncAction({ keepBusyOnSuccess: true });

  const characterQuery = useCharacter(characterId);
  const weightTracking =
    characterQuery.status === "ready"
      ? characterQuery.data.weight_tracking
      : true;

  const allTags = useCharacterTags(characterId);
  const activeTagIds = new Set(allTags.map((tag) => tag.tag_id));
  const visibleSelectedTagIds = selectedTagIds.filter((id) =>
    activeTagIds.has(id),
  );

  const containers = useCharacterContainers(characterId);
  const containerList = containers.data;

  const defaultContainerId =
    selectedContainerId === null
      ? ((containerList.find((entry) => entry.carrying) ?? containerList[0])
          ?.storage_location_id ?? null)
      : null;
  const containerId = selectedContainerId ?? defaultContainerId;

  const purse =
    characterQuery.status === "ready" ? toCoinPurse(characterQuery.data) : null;

  const parsedPaidAmount = parseNonNegative(paidAmountText);
  const paidCopper = amountToCopper(parsedPaidAmount, paidCurrency);

  const toggleSection = (section: Exclude<ExpandedSection, null>) => {
    setExpanded((prev) => (prev === section ? null : section));
  };

  const toggleTag = (tagId: number) => {
    setSelectedTagIds((prev) =>
      prev.includes(tagId)
        ? prev.filter((id) => id !== tagId)
        : [...prev, tagId],
    );
  };

  const parseOptionalValue = (): {
    value: NonNegativeNumber | null;
    value_currency: CoinDenomination | null;
  } => {
    const parsed = parseOptionalNonNegative(valueText);
    if (parsed === null) {
      return { value: null, value_currency: null };
    }
    return { value: parsed, value_currency: valueCurrency };
  };

  const buildAcquisition = (): ItemAcquisition | undefined => {
    if (acquisitionKind === "none") {
      return undefined;
    }
    const trimmedNote = acquisitionNote.trim();
    const note = trimmedNote.length > 0 ? trimmedNote : undefined;
    if (acquisitionKind === "looted" || acquisitionKind === "found") {
      return { kind: acquisitionKind, note };
    }
    return {
      kind: "bought",
      amount: parsedPaidAmount,
      denomination: paidCurrency,
      deductFromPurse: shouldDeductFromPurse && paidCopper > 0,
      note,
    };
  };

  const submit = () => {
    const trimmedName = itemInput.name.trim();
    if (trimmedName.length === 0 || containerId === null) {
      return;
    }

    Keyboard.dismiss();

    const quantity = parseClampedPositiveInt(quantityText);
    const weight = weightTracking ? parseNonNegative(weightText) : ZERO;
    const { value, value_currency } = parseOptionalValue();
    const trimmedDescription = itemInput.description?.trim() ?? "";
    const acquisition = buildAcquisition();
    const targetContainerId = containerId;

    void action.run(async () => {
      await createItem(
        db,
        {
          ...itemInput,
          name: trimmedName,
          description:
            trimmedDescription.length > 0 ? trimmedDescription : null,
          quantity,
          storage_location_id: targetContainerId,
          weight,
          value,
          value_currency,
        },
        visibleSelectedTagIds,
        acquisition,
      );
      returnToInventory();
    }, "Failed to save item.");
  };

  const valueSummary =
    valueText.trim().length > 0
      ? `${valueText.trim()} ${valueCurrency}`
      : "Add";
  const acquisitionSummary =
    ACQUISITION_OPTIONS.find((option) => option.id === acquisitionKind)
      ?.label ?? "None";

  const chipRow = {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: theme.spacing.xs,
  } as const;

  const expandedBody = {
    paddingHorizontal: theme.spacing.md,
    paddingBottom: theme.spacing.md,
  } as const;

  const expandedBodyWithGap = {
    ...expandedBody,
    gap: theme.spacing.sm,
  } as const;

  const unitChipColor = (selected: boolean) =>
    selected ? theme.colors.accent : theme.colors.border;

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <AppHeader title="New item" />
      <KeyboardAwareScrollView
        style={{ flex: 1 }}
        bottomOffset={FORM_FOOTER_OFFSET}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: theme.spacing.md,
          gap: theme.spacing.md,
        }}
      >
        <View style={{ gap: theme.spacing.sm }}>
          <Input
            placeholder="Name"
            value={itemInput.name}
            testID="item-name-input"
            onChangeText={(text) =>
              setItemInput((prev) => ({ ...prev, name: text }))
            }
          />
          <Input
            placeholder="Description"
            value={itemInput.description ?? ""}
            testID="item-description-input"
            onChangeText={(text) =>
              setItemInput((prev) => ({ ...prev, description: text }))
            }
          />
        </View>

        <ItemQuantityWeightRow
          quantityText={quantityText}
          onChangeQuantityText={setQuantityText}
          weightText={weightText}
          onChangeWeightText={setWeightText}
          showWeight={weightTracking}
        />

        <View style={{ gap: theme.spacing.xs }}>
          <SectionLabel label="Container" />
          {containerList.length === 0 ? (
            <ThemedText variant="subhead">No containers</ThemedText>
          ) : (
            <View style={chipRow}>
              {containerList.map((container) => {
                const selected = containerId === container.storage_location_id;
                return (
                  <BadgeChip
                    key={`item-container-${container.storage_location_id}`}
                    label={container.name}
                    onPress={() =>
                      setSelectedContainerId(container.storage_location_id)
                    }
                    selected={selected}
                    color={unitChipColor(selected)}
                    testID={`item-container-${container.storage_location_id}`}
                  />
                );
              })}
            </View>
          )}
        </View>

        <View style={{ gap: theme.spacing.xs }}>
          <SectionLabel label="Tags" />
          <TagPicker
            tags={allTags}
            selectedTagIds={selectedTagIds}
            onToggle={toggleTag}
          />
        </View>

        <View style={{ gap: theme.spacing.xs }}>
          <SectionLabel label="Optional details" />
          <DisclosureCard>
            <DisclosureRow
              label="Value"
              summary={valueSummary}
              highlighted={valueText.trim().length > 0}
              isOpen={expanded === "value"}
              onPress={() => toggleSection("value")}
              testID="item-value-row"
            />
            {expanded === "value" ? (
              <View style={expandedBody}>
                <CoinInput
                  amountText={valueText}
                  onChangeAmountText={setValueText}
                  currency={valueCurrency}
                  onChangeCurrency={setValueCurrency}
                  placeholder="Value"
                  testIdPrefix="item-value"
                />
              </View>
            ) : null}

            <CardDivider />
            <DisclosureRow
              label="Acquisition"
              summary={acquisitionSummary}
              highlighted={acquisitionKind !== "none"}
              isOpen={expanded === "acquisition"}
              onPress={() => toggleSection("acquisition")}
              testID="item-acquisition-row"
            />
            {expanded === "acquisition" ? (
              <View style={expandedBodyWithGap}>
                <View style={chipRow}>
                  {ACQUISITION_OPTIONS.map((option) => {
                    const selected = acquisitionKind === option.id;
                    return (
                      <BadgeChip
                        key={`acquisition-${option.id}`}
                        label={option.label}
                        onPress={() => {
                          setAcquisitionKind(option.id);
                          if (
                            option.id === "bought" &&
                            paidAmountText.trim().length === 0 &&
                            valueText.trim().length > 0
                          ) {
                            setPaidAmountText(valueText.trim());
                            setPaidCurrency(valueCurrency);
                          }
                        }}
                        selected={selected}
                        color={unitChipColor(selected)}
                        testID={`item-acquisition-${option.id}`}
                      />
                    );
                  })}
                </View>

                {acquisitionKind === "bought" ? (
                  <View style={{ gap: theme.spacing.sm }}>
                    <CoinInput
                      amountText={paidAmountText}
                      onChangeAmountText={setPaidAmountText}
                      currency={paidCurrency}
                      onChangeCurrency={setPaidCurrency}
                      placeholder="Amount paid"
                      testIdPrefix="item-paid"
                    />
                    {purse !== null ? (
                      <ThemedText
                        variant="caption"
                        style={{ fontVariant: ["tabular-nums"] }}
                      >
                        Purse: {formatPurseSummary(purse)}
                      </ThemedText>
                    ) : null}
                    {paidCopper > 0 ? (
                      <SwitchRow
                        label="Deduct from purse"
                        description="Turn off if another party member paid"
                        value={shouldDeductFromPurse}
                        onValueChange={setShouldDeductFromPurse}
                        paddingHorizontal={0}
                        paddingVertical={0}
                        switchAccessible={false}
                        testID="item-deduct-purse-toggle"
                      />
                    ) : null}
                    {shouldDeductFromPurse && purse !== null ? (
                      <PursePreview
                        purse={purse}
                        direction="spend"
                        amountText={paidAmountText}
                        currency={paidCurrency}
                        label="After purchase"
                        onSkipPurse={() => setShouldDeductFromPurse(false)}
                        onUseAvailable={(amount, nextCurrency) => {
                          setPaidAmountText(amount);
                          setPaidCurrency(nextCurrency);
                        }}
                      />
                    ) : null}
                    <Input
                      placeholder="Note (optional)"
                      value={acquisitionNote}
                      onChangeText={setAcquisitionNote}
                      testID="item-acquisition-note-input"
                    />
                  </View>
                ) : null}

                {acquisitionKind === "looted" || acquisitionKind === "found" ? (
                  <Input
                    placeholder="Source (optional)"
                    value={acquisitionNote}
                    onChangeText={setAcquisitionNote}
                    testID="item-acquisition-note-input"
                  />
                ) : null}
              </View>
            ) : null}

            <CardDivider />
            <DisclosureRow
              label="Rarity"
              summary={itemInput.rarity}
              highlighted={itemInput.rarity !== "Common"}
              isOpen={expanded === "rarity"}
              onPress={() => toggleSection("rarity")}
              testID="item-rarity-row"
            />
            {expanded === "rarity" ? (
              <View style={expandedBody}>
                <RarityPicker
                  value={itemInput.rarity}
                  onChange={(rarity) =>
                    setItemInput((prev) => ({ ...prev, rarity }))
                  }
                  testIdPrefix="item-rarity"
                />
              </View>
            ) : null}
          </DisclosureCard>
        </View>

        {action.error !== null ? (
          <ThemedText variant="caption" style={{ color: theme.colors.error }}>
            {action.error}
          </ThemedText>
        ) : null}
      </KeyboardAwareScrollView>
      <FormFooter>
        <Button
          title="Create"
          onPress={submit}
          loading={action.submitting}
          disabled={
            action.submitting ||
            itemInput.name.trim().length === 0 ||
            containerId === null
          }
          testID="create-item-button"
          fullWidth
        />
      </FormFooter>
    </View>
  );
};

export default CreateItemForm;
