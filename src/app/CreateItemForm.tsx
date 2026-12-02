import AppHeader from "@/components/Basic/AppHeader";
import { BadgeChip } from "@/components/Basic/Badge";
import Button from "@/components/Basic/Button";
import { CardDivider, DisclosureBody, DisclosureCard, DisclosureRow, SectionLabel } from "@/components/Basic/DisclosureSection";
import FormFooter, { FORM_FOOTER_OFFSET } from "@/components/Basic/FormFooter";
import CoinInput from "@/components/CoinInput";
import Input from "@/components/Basic/Input";
import ItemQuantityWeightRow from "@/components/ItemQuantityWeightRow";
import ThemedText from "@/components/Basic/ThemedText";
import RarityPicker from "@/components/RarityPicker";
import TagPicker from "@/components/TagPicker";
import ItemAcquisitionSection, {
  AcquisitionChoice,
  AcquisitionDraft,
  ACQUISITION_OPTIONS,
} from "@/components/item-form/ItemAcquisitionSection";
import { Rarity } from "@/constants/databaseTypes";
import { useDatabase } from "@/db/DatabaseProvider";
import { createItem, ItemAcquisition } from "@/db/repositories";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { useCharacter } from "@/hooks/useCharacter";
import { useCharacterContainers } from "@/hooks/useCharacterContainers";
import { useCharacterTags } from "@/hooks/useCharacterTags";
import { useSelectedCharacter } from "@/stores/CharacterContext";
import { useTheme } from "@/stores/ThemeContext";
import { amountToCopper, CoinDenomination, toCoinPurse } from "@/utils/currency";
import { returnToInventory } from "@/utils/navigation";
import { parseClampedPositiveInt, parseNonNegative, parseOptionalNonNegative, ZERO } from "@/utils/numbers";
import { parseIdParam } from "@/utils/params";
import { useLocalSearchParams } from "expo-router";
import { useReducer } from "react";
import { Keyboard, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";

type ExpandedSection = "value" | "acquisition" | "rarity" | null;
type SectionId = Exclude<ExpandedSection, null>;

interface ItemFormState {
  name: string;
  description: string;
  rarity: Rarity;
  weightText: string;
  quantityText: string;
  valueText: string;
  valueCurrency: CoinDenomination;
  selectedTagIds: number[];
  selectedContainerId: number | null;
  expanded: ExpandedSection;
  acquisition: AcquisitionDraft;
}

type ItemFormAction =
  | { type: "PATCH"; patch: Partial<ItemFormState> }
  | { type: "PATCH_ACQUISITION"; patch: Partial<AcquisitionDraft> }
  | { type: "TOGGLE_TAG"; tagId: number }
  | { type: "TOGGLE_SECTION"; section: SectionId }
  | { type: "SELECT_ACQUISITION"; choice: AcquisitionChoice };

const createInitialState = (storageId?: number): ItemFormState => ({
  name: "",
  description: "",
  rarity: "Common",
  weightText: "1",
  quantityText: "1",
  valueText: "",
  valueCurrency: "gp",
  selectedTagIds: [],
  selectedContainerId: storageId ?? null,
  expanded: null,
  acquisition: {
    kind: "none",
    paidAmountText: "",
    paidCurrency: "gp",
    shouldDeductFromPurse: true,
    note: "",
  },
});

const itemFormReducer = (state: ItemFormState, action: ItemFormAction): ItemFormState => {
  switch (action.type) {
    case "PATCH":
      return { ...state, ...action.patch };
    case "PATCH_ACQUISITION":
      return { ...state, acquisition: { ...state.acquisition, ...action.patch } };
    case "TOGGLE_TAG": {
      const { selectedTagIds } = state;
      return {
        ...state,
        selectedTagIds: selectedTagIds.includes(action.tagId)
          ? selectedTagIds.filter((id) => id !== action.tagId)
          : [...selectedTagIds, action.tagId],
      };
    }
    case "TOGGLE_SECTION":
      return { ...state, expanded: state.expanded === action.section ? null : action.section };
    case "SELECT_ACQUISITION": {
      const { acquisition, valueText, valueCurrency } = state;
      const shouldPrefill =
        action.choice === "bought" &&
        acquisition.paidAmountText.trim().length === 0 &&
        valueText.trim().length > 0;
      return {
        ...state,
        acquisition: {
          ...acquisition,
          kind: action.choice,
          ...(shouldPrefill && { paidAmountText: valueText.trim(), paidCurrency: valueCurrency }),
        },
      };
    }
  }
};

const CreateItemForm = () => {
  const character = useSelectedCharacter();
  const { storageId } = useLocalSearchParams<{ storageId?: string }>();
  return <ItemFormBody key={character.id} characterId={character.id} storageId={parseIdParam(storageId) ?? undefined} />;
};

const ItemFormBody = ({
  characterId,
  storageId,
}: {
  characterId: number;
  storageId?: number;
}) => {
  const { colors, spacing } = useTheme();
  const db = useDatabase();
  const [state, dispatch] = useReducer(itemFormReducer, storageId, createInitialState);
  const patch = (next: Partial<ItemFormState>) => dispatch({ type: "PATCH", patch: next });
  const action = useAsyncAction({ keepBusyOnSuccess: true });

  const characterQuery = useCharacter(characterId);
  const weightTracking =
    characterQuery.status === "ready" ? characterQuery.data.weight_tracking : true;

  const allTags = useCharacterTags(characterId);
  const activeTagIds = new Set(allTags.map((tag) => tag.tag_id));
  const visibleSelectedTagIds = state.selectedTagIds.filter((id) => activeTagIds.has(id));

  const containerList = useCharacterContainers(characterId).data;
  const fallbackContainer = containerList.find((entry) => entry.carrying) ?? containerList[0];
  const containerId = state.selectedContainerId ?? fallbackContainer?.storage_location_id ?? null;
  const purse = characterQuery.status === "ready" ? toCoinPurse(characterQuery.data) : null;

  const { acquisition } = state;
  const paidAmount = parseNonNegative(acquisition.paidAmountText);
  const paidCopper = amountToCopper(paidAmount, acquisition.paidCurrency);

  const buildAcquisition = (): ItemAcquisition | undefined => {
    if (acquisition.kind === "none") {
      return undefined;
    }
    const trimmedNote = acquisition.note.trim();
    const note = trimmedNote.length > 0 ? trimmedNote : undefined;
    if (acquisition.kind === "looted" || acquisition.kind === "found") {
      return { kind: acquisition.kind, note };
    }
    return {
      kind: "bought",
      amount: paidAmount,
      denomination: acquisition.paidCurrency,
      deductFromPurse: acquisition.shouldDeductFromPurse && paidCopper > 0,
      note,
    };
  };

  const submit = () => {
    const trimmedName = state.name.trim();
    if (trimmedName.length === 0 || containerId === null) {
      return;
    }
    Keyboard.dismiss();

    const value = parseOptionalNonNegative(state.valueText);
    const description = state.description.trim();
    const acquisitionInput = buildAcquisition();

    void action.run(async () => {
      await createItem(
        db,
        {
          name: trimmedName,
          description: description.length > 0 ? description : null,
          rarity: state.rarity,
          character_id: characterId,
          properties: null,
          quantity: parseClampedPositiveInt(state.quantityText),
          storage_location_id: containerId,
          weight: weightTracking ? parseNonNegative(state.weightText) : ZERO,
          value,
          value_currency: value === null ? null : state.valueCurrency,
        },
        visibleSelectedTagIds,
        acquisitionInput,
      );
      returnToInventory();
    }, "Failed to save item.");
  };

  const valueSummary = state.valueText.trim().length > 0 ? `${state.valueText.trim()} ${state.valueCurrency}` : "Add";
  const acquisitionSummary = ACQUISITION_OPTIONS.find((option) => option.id === acquisition.kind)?.label ?? "None";
  const toggle = (section: SectionId) => dispatch({ type: "TOGGLE_SECTION", section });

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <AppHeader title="New item" />
      <KeyboardAwareScrollView
        style={{ flex: 1 }}
        bottomOffset={FORM_FOOTER_OFFSET}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: spacing.md, gap: spacing.md }}
      >
        <View style={{ gap: spacing.sm }}>
          <Input
            placeholder="Name"
            value={state.name}
            testID="item-name-input"
            onChangeText={(name) => patch({ name })}
          />
          <Input
            placeholder="Description"
            value={state.description}
            testID="item-description-input"
            onChangeText={(description) => patch({ description })}
          />
        </View>

        <ItemQuantityWeightRow
          quantityText={state.quantityText}
          onChangeQuantityText={(quantityText) => patch({ quantityText })}
          weightText={state.weightText}
          onChangeWeightText={(weightText) => patch({ weightText })}
          showWeight={weightTracking}
        />

        <View style={{ gap: spacing.xs }}>
          <SectionLabel label="Container" />
          {containerList.length === 0 ? (
            <ThemedText variant="subhead">No containers</ThemedText>
          ) : (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }}>
              {containerList.map((container) => (
                <BadgeChip
                  key={`item-container-${container.storage_location_id}`}
                  label={container.name}
                  onPress={() => patch({ selectedContainerId: container.storage_location_id })}
                  selected={containerId === container.storage_location_id}
                  testID={`item-container-${container.storage_location_id}`}
                />
              ))}
            </View>
          )}
        </View>

        <View style={{ gap: spacing.xs }}>
          <SectionLabel label="Tags" />
          <TagPicker
            tags={allTags}
            selectedTagIds={state.selectedTagIds}
            onToggle={(tagId) => dispatch({ type: "TOGGLE_TAG", tagId })}
          />
        </View>

        <View style={{ gap: spacing.xs }}>
          <SectionLabel label="Optional details" />
          <DisclosureCard>
            <DisclosureRow
              label="Value"
              summary={valueSummary}
              highlighted={state.valueText.trim().length > 0}
              isOpen={state.expanded === "value"}
              onPress={() => toggle("value")}
              testID="item-value-row"
            />
            {state.expanded === "value" ? (
              <DisclosureBody gap="none">
                <CoinInput
                  amountText={state.valueText}
                  onChangeAmountText={(valueText) => patch({ valueText })}
                  currency={state.valueCurrency}
                  onChangeCurrency={(valueCurrency) => patch({ valueCurrency })}
                  placeholder="Value"
                  testIdPrefix="item-value"
                />
              </DisclosureBody>
            ) : null}
            <CardDivider />
            <DisclosureRow
              label="Acquisition"
              summary={acquisitionSummary}
              highlighted={acquisition.kind !== "none"}
              isOpen={state.expanded === "acquisition"}
              onPress={() => toggle("acquisition")}
              testID="item-acquisition-row"
            />
            {state.expanded === "acquisition" ? (
              <ItemAcquisitionSection
                draft={acquisition}
                purse={purse}
                onSelect={(choice) => dispatch({ type: "SELECT_ACQUISITION", choice })}
                onPatch={(next) => dispatch({ type: "PATCH_ACQUISITION", patch: next })}
              />
            ) : null}
            <CardDivider />
            <DisclosureRow
              label="Rarity"
              summary={state.rarity}
              highlighted={state.rarity !== "Common"}
              isOpen={state.expanded === "rarity"}
              onPress={() => toggle("rarity")}
              testID="item-rarity-row"
            />
            {state.expanded === "rarity" ? (
              <DisclosureBody gap="none">
                <RarityPicker
                  value={state.rarity}
                  onChange={(rarity) => patch({ rarity })}
                  testIdPrefix="item-rarity"
                />
              </DisclosureBody>
            ) : null}
          </DisclosureCard>
        </View>

        {action.error !== null ? (
          <ThemedText variant="caption" style={{ color: colors.error }}>
            {action.error}
          </ThemedText>
        ) : null}
      </KeyboardAwareScrollView>
      <FormFooter>
        <Button
          title="Create"
          onPress={submit}
          loading={action.submitting}
          disabled={action.submitting || state.name.trim().length === 0 || containerId === null}
          testID="create-item-button"
          fullWidth
        />
      </FormFooter>
    </View>
  );
};

export default CreateItemForm;
