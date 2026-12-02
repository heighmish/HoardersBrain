import AppHeader from "@/components/Basic/AppHeader";
import { BadgeChip } from "@/components/Basic/Badge";
import Button from "@/components/Basic/Button";
import {
  CardDivider,
  DisclosureBody,
  DisclosureCard,
  DisclosureRow,
  SectionLabel,
} from "@/components/Basic/DisclosureSection";
import FormFooter, { FORM_FOOTER_OFFSET } from "@/components/Basic/FormFooter";
import Input from "@/components/Basic/Input";
import NumericInput from "@/components/Basic/NumericInput";
import { QueryScreenState } from "@/components/Basic/ScreenState";
import ThemedText from "@/components/Basic/ThemedText";
import CoinInput from "@/components/CoinInput";
import RarityPicker from "@/components/RarityPicker";
import TagPicker from "@/components/TagPicker";
import type { Rarity } from "@/constants/databaseTypes";
import { useDatabase } from "@/db/DatabaseProvider";
import {
  deleteItemTemplate,
  ItemTemplateInput,
  updateItemTemplate,
  upsertItemTemplate,
} from "@/db/repositories";
import type { ItemTemplate } from "@/db/schema";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { useCharacterTags } from "@/hooks/useCharacterTags";
import { useItemTemplate } from "@/hooks/useItemTemplate";
import { useItemTemplates } from "@/hooks/useItemTemplates";
import { useSelectedCharacter } from "@/stores/CharacterContext";
import { useTheme } from "@/stores/ThemeContext";
import type { CoinDenomination } from "@/utils/currency";
import {
  findTemplateByName,
  normalizeTemplateTagNames,
  resolveTemplateTagIds,
} from "@/utils/itemTemplates";
import {
  parseNonNegative,
  parseOptionalNonNegative,
  stepDecimalText,
} from "@/utils/numbers";
import { parseIdParam } from "@/utils/params";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Keyboard, Pressable, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";

type ExpandedSection = "value" | "rarity" | null;

const sameTagNames = (
  left: readonly string[],
  right: readonly string[],
): boolean => {
  if (left.length !== right.length) {
    return false;
  }
  const rightKeys = new Set(right.map((name) => name.trim().toLowerCase()));
  return left.every((name) => rightKeys.has(name.trim().toLowerCase()));
};

const TemplateForm = () => {
  const theme = useTheme();
  const { templateId } = useLocalSearchParams<{ templateId?: string }>();
  const editingId = parseIdParam(templateId);

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <AppHeader
        title={editingId === null ? "New template" : "Edit template"}
      />
      {editingId === null ? (
        <TemplateFormBody initialTemplate={null} />
      ) : (
        <EditTemplateLoader templateId={editingId} />
      )}
    </View>
  );
};

const leaveTemplateForm = () => {
  if (router.canGoBack()) {
    router.back();
    return;
  }
  router.replace("/ItemLibrary");
};

const EditTemplateLoader = ({ templateId }: { templateId: number }) => {
  const template = useItemTemplate(templateId);

  if (template.status !== "ready") {
    return (
      <QueryScreenState
        status={template.status}
        errorMessage="Failed to load template"
        missingMessage="Template not found."
        onBack={leaveTemplateForm}
      />
    );
  }

  return (
    <TemplateFormBody
      key={template.data.template_id}
      initialTemplate={template.data}
    />
  );
};

interface TemplateFormBodyProps {
  initialTemplate: ItemTemplate | null;
}

const TemplateFormBody = ({ initialTemplate }: TemplateFormBodyProps) => {
  const theme = useTheme();
  const db = useDatabase();
  const character = useSelectedCharacter();
  const allTags = useCharacterTags(character.id);
  const allTemplates = useItemTemplates();
  const { submitting, error, run } = useAsyncAction({
    keepBusyOnSuccess: true,
  });

  const [name, setName] = useState(initialTemplate?.name ?? "");
  const [description, setDescription] = useState(
    initialTemplate?.description ?? "",
  );
  const [weightText, setWeightText] = useState(
    initialTemplate === null ? "1" : String(initialTemplate.weight),
  );
  const [rarity, setRarity] = useState<Rarity>(
    initialTemplate?.rarity ?? "Common",
  );
  const [valueText, setValueText] = useState(() => {
    const value = initialTemplate?.value;
    return value === null || value === undefined ? "" : String(value);
  });
  const [valueCurrency, setValueCurrency] = useState<CoinDenomination>(
    initialTemplate?.value_currency ?? "gp",
  );
  const [selectedTagNames, setSelectedTagNames] = useState<string[]>(() =>
    normalizeTemplateTagNames(initialTemplate?.default_tags ?? []),
  );
  const [expanded, setExpanded] = useState<ExpandedSection>(null);

  const adjustWeight = (delta: number) => {
    setWeightText((current) => stepDecimalText(current, delta));
  };

  const toggleTag = (tagId: number) => {
    const tag = allTags.find((candidate) => candidate.tag_id === tagId);
    if (tag === undefined) {
      return;
    }

    const key = tag.name.trim().toLowerCase();
    setSelectedTagNames((current) => {
      const selected = current.some(
        (existing) => existing.trim().toLowerCase() === key,
      );
      return selected
        ? current.filter((existing) => existing.trim().toLowerCase() !== key)
        : normalizeTemplateTagNames([...current, tag.name]);
    });
  };

  const removeTagName = (tagName: string) => {
    const key = tagName.trim().toLowerCase();
    setSelectedTagNames((current) =>
      current.filter((existing) => existing.trim().toLowerCase() !== key),
    );
  };

  const toggle = (section: Exclude<ExpandedSection, null>) =>
    setExpanded((prev) => (prev === section ? null : section));

  const trimmedName = name.trim();
  const normalizedDescription =
    description.trim().length > 0 ? description.trim() : null;
  const initialDescription =
    initialTemplate === null
      ? null
      : initialTemplate.description?.trim() || null;
  const parsedWeight = parseNonNegative(weightText);
  const parsedValue = parseOptionalNonNegative(valueText);
  const normalizedTags = normalizeTemplateTagNames(selectedTagNames);
  const initialTags =
    initialTemplate === null
      ? []
      : normalizeTemplateTagNames(initialTemplate.default_tags);
  const selectedTagIds = resolveTemplateTagIds(selectedTagNames, allTags);

  const availableTagKeys = new Set(
    allTags.map((tag) => tag.name.trim().toLowerCase()),
  );
  const unmatchedTagNames = selectedTagNames.filter(
    (tagName) => !availableTagKeys.has(tagName.trim().toLowerCase()),
  );

  const duplicate = findTemplateByName(allTemplates.data, trimmedName);
  const nameConflict =
    duplicate !== undefined &&
    duplicate.template_id !== initialTemplate?.template_id;

  const isDirty =
    initialTemplate !== null &&
    (trimmedName !== initialTemplate.name ||
      normalizedDescription !== initialDescription ||
      parsedWeight !== initialTemplate.weight ||
      rarity !== initialTemplate.rarity ||
      parsedValue !== initialTemplate.value ||
      (parsedValue !== null &&
        valueCurrency !== initialTemplate.value_currency) ||
      !sameTagNames(normalizedTags, initialTags));

  const submit = () => {
    if (
      trimmedName.length === 0 ||
      nameConflict ||
      (initialTemplate !== null && !isDirty)
    ) {
      return;
    }

    Keyboard.dismiss();

    const input: ItemTemplateInput = {
      name: trimmedName,
      description: normalizedDescription,
      weight: parsedWeight,
      rarity,
      value: parsedValue,
      value_currency: parsedValue === null ? null : valueCurrency,
      default_tags: normalizedTags,
    };

    void run(async () => {
      if (initialTemplate === null) {
        await upsertItemTemplate(db, input);
      } else {
        await updateItemTemplate(db, initialTemplate.template_id, input);
      }
      leaveTemplateForm();
    }, "Failed to save template.");
  };

  const handleDelete = () => {
    if (initialTemplate === null) {
      return;
    }

    Keyboard.dismiss();
    void run(async () => {
      await deleteItemTemplate(db, initialTemplate.template_id);
      leaveTemplateForm();
    }, "Failed to delete template.");
  };

  const valueSummary =
    valueText.trim().length > 0
      ? `${valueText.trim()} ${valueCurrency}`
      : "Add";

  return (
    <View style={{ flex: 1 }}>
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
            value={name}
            testID="template-name-input"
            onChangeText={setName}
          />
          <Input
            placeholder="Description"
            multiline
            value={description}
            testID="template-description-input"
            onChangeText={setDescription}
          />
        </View>

        <View style={{ gap: theme.spacing.xs }}>
          <SectionLabel label="Weight" />
          <NumericInput
            value={weightText}
            testID="template-weight-input"
            onChangeText={setWeightText}
            buttonDecrement={() => adjustWeight(-0.5)}
            buttonIncrement={() => adjustWeight(0.5)}
          />
        </View>

        <View style={{ gap: theme.spacing.xs }}>
          <SectionLabel label="Default tags" />
          {allTags.length === 0 ? (
            <ThemedText variant="subhead">No tags</ThemedText>
          ) : (
            <TagPicker
              tags={allTags}
              selectedTagIds={selectedTagIds}
              onToggle={toggleTag}
            />
          )}
          {unmatchedTagNames.length > 0 ? (
            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                gap: theme.spacing.xs,
              }}
            >
              {unmatchedTagNames.map((tagName) => (
                <BadgeChip
                  key={`template-extra-tag-${tagName.trim().toLowerCase()}`}
                  label={tagName}
                  onPress={() => removeTagName(tagName)}
                  selected
                  accessibilityLabel={`Remove ${tagName}`}
                  testID={`template-extra-tag-${tagName
                    .trim()
                    .toLowerCase()
                    .replace(/\s+/g, "-")}`}
                />
              ))}
            </View>
          ) : null}
        </View>

        <View style={{ gap: theme.spacing.xs }}>
          <SectionLabel label="Optional details" />
          <DisclosureCard>
            <DisclosureRow
              label="Value"
              summary={valueSummary}
              highlighted={valueText.trim().length > 0}
              isOpen={expanded === "value"}
              onPress={() => toggle("value")}
              testID="template-value-row"
            />
            {expanded === "value" ? (
              <DisclosureBody gap="none">
                <CoinInput
                  amountText={valueText}
                  onChangeAmountText={setValueText}
                  currency={valueCurrency}
                  onChangeCurrency={setValueCurrency}
                  placeholder="Value"
                  testIdPrefix="template-value"
                />
              </DisclosureBody>
            ) : null}
            <CardDivider />
            <DisclosureRow
              label="Rarity"
              summary={rarity}
              highlighted={rarity !== "Common"}
              isOpen={expanded === "rarity"}
              onPress={() => toggle("rarity")}
              testID="template-rarity-row"
            />
            {expanded === "rarity" ? (
              <DisclosureBody gap="none">
                <RarityPicker
                  value={rarity}
                  onChange={setRarity}
                  testIdPrefix="template-rarity"
                />
              </DisclosureBody>
            ) : null}
          </DisclosureCard>
        </View>

        {initialTemplate !== null ? (
          <View style={{ gap: theme.spacing.xs }}>
            <SectionLabel label="Actions" />
            <DisclosureCard>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Delete template"
                disabled={submitting}
                onPress={handleDelete}
                testID="delete-template-button"
                style={({ pressed }) => ({
                  minHeight: theme.layout.touchMin,
                  justifyContent: "center",
                  paddingHorizontal: theme.spacing.md,
                  paddingVertical: theme.spacing.sm,
                  opacity: pressed ? theme.opacity.pressed : 1,
                })}
              >
                <ThemedText
                  variant="body"
                  style={{ color: theme.colors.error }}
                >
                  Delete template
                </ThemedText>
              </Pressable>
            </DisclosureCard>
          </View>
        ) : null}

        {nameConflict || error !== null ? (
          <ThemedText variant="caption" style={{ color: theme.colors.error }}>
            {nameConflict ? "A template with that name already exists" : error}
          </ThemedText>
        ) : null}
      </KeyboardAwareScrollView>
      <FormFooter>
        <Button
          title={initialTemplate === null ? "Create" : "Save"}
          onPress={submit}
          testID="save-template-button"
          loading={submitting}
          disabled={
            submitting ||
            trimmedName.length === 0 ||
            nameConflict ||
            (initialTemplate !== null && !isDirty)
          }
          fullWidth
        />
      </FormFooter>
    </View>
  );
};

export default TemplateForm;
