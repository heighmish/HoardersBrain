import AppHeader from "@/components/Basic/AppHeader";
import Button from "@/components/Basic/Button";
import {
  CardActionRow,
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
import { Rarity } from "@/constants/databaseTypes";
import { useDatabase } from "@/db/DatabaseProvider";
import {
  createItemTemplate,
  deleteItemTemplate,
  updateItemTemplate,
} from "@/db/repositories";
import type { ItemTemplate } from "@/db/schema";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { useCharacterTags } from "@/hooks/useCharacterTags";
import { useItemTemplate } from "@/hooks/useItemTemplate";
import { useSelectedCharacter } from "@/stores/CharacterContext";
import { useTheme } from "@/stores/ThemeContext";
import type { CoinDenomination } from "@/utils/currency";
import {
  normalizeTemplateTagNames,
  resolveTemplateTagIds,
} from "@/utils/itemTemplates";
import { parseOptionalNonNegative, stepDecimalText } from "@/utils/numbers";
import { parseIdParam } from "@/utils/params";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Keyboard, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";

type ExpandedSection = "value" | "rarity" | null;

interface TemplateDraft {
  name: string;
  description: string;
  weightText: string;
  rarity: Rarity;
  valueText: string;
  valueCurrency: CoinDenomination;
  tagNames: string[];
}

const initialDraft = (template: ItemTemplate | null): TemplateDraft =>
  template === null
    ? {
        name: "",
        description: "",
        weightText: "1",
        rarity: "Common",
        valueText: "",
        valueCurrency: "gp",
        tagNames: [],
      }
    : {
        name: template.name,
        description: template.description ?? "",
        weightText: String(template.weight),
        rarity: template.rarity,
        valueText: template.value === null ? "" : String(template.value),
        valueCurrency: template.value_currency ?? "gp",
        tagNames: normalizeTemplateTagNames(template.default_tags),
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

const TemplateFormBody = ({
  initialTemplate,
}: {
  initialTemplate: ItemTemplate | null;
}) => {
  const theme = useTheme();
  const db = useDatabase();
  const character = useSelectedCharacter();
  const allTags = useCharacterTags(character.id);
  const {
    submitting,
    error: actionError,
    run,
  } = useAsyncAction({
    keepBusyOnSuccess: true,
  });

  const [draft, setDraft] = useState<TemplateDraft>(() =>
    initialDraft(initialTemplate),
  );
  const [validationError, setValidationError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<ExpandedSection>(null);

  const patchDraft = (next: Partial<TemplateDraft>) =>
    setDraft((prev) => ({ ...prev, ...next }));

  const adjustWeight = (delta: number) => {
    setDraft((prev) => ({
      ...prev,
      weightText: stepDecimalText(prev.weightText, delta),
    }));
  };

  const toggleTag = (tagId: number) => {
    const tag = allTags.find((candidate) => candidate.tag_id === tagId);
    if (tag === undefined) {
      return;
    }

    const key = tag.name.trim().toLowerCase();
    setDraft((prev) => {
      const selected = prev.tagNames.some(
        (existing) => existing.trim().toLowerCase() === key,
      );
      return {
        ...prev,
        tagNames: selected
          ? prev.tagNames.filter(
              (existing) => existing.trim().toLowerCase() !== key,
            )
          : normalizeTemplateTagNames([...prev.tagNames, tag.name]),
      };
    });
  };

  const toggle = (section: Exclude<ExpandedSection, null>) =>
    setExpanded((prev) => (prev === section ? null : section));

  const selectedTagIds = resolveTemplateTagIds(draft.tagNames, allTags);

  const handleSave = () => {
    const name = draft.name.trim();
    if (name.length === 0) {
      setValidationError("Enter a template name.");
      return;
    }
    const weight = parseOptionalNonNegative(draft.weightText);
    if (weight === null) {
      setValidationError("Weight must be zero or more.");
      return;
    }
    const value = parseOptionalNonNegative(draft.valueText);
    if (value === null && draft.valueText.trim().length > 0) {
      setValidationError("Value must be zero or more.");
      return;
    }

    setValidationError(null);
    Keyboard.dismiss();

    const description = draft.description.trim();
    const input = {
      name,
      description: description.length > 0 ? description : null,
      weight,
      rarity: draft.rarity,
      value,
      value_currency: value === null ? null : draft.valueCurrency,
      default_tags: draft.tagNames,
    };

    void run(async () => {
      if (initialTemplate === null) {
        await createItemTemplate(db, input);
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
    draft.valueText.trim().length > 0
      ? `${draft.valueText.trim()} ${draft.valueCurrency}`
      : "Add";
  const formError = validationError ?? actionError;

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
            value={draft.name}
            testID="template-name-input"
            onChangeText={(name) => patchDraft({ name })}
          />
          <Input
            placeholder="Description"
            multiline
            value={draft.description}
            testID="template-description-input"
            onChangeText={(description) => patchDraft({ description })}
          />
        </View>

        <View style={{ gap: theme.spacing.xs }}>
          <SectionLabel label="Weight" />
          <NumericInput
            value={draft.weightText}
            testID="template-weight-input"
            onChangeText={(weightText) => patchDraft({ weightText })}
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
        </View>

        <View style={{ gap: theme.spacing.xs }}>
          <SectionLabel label="Optional details" />
          <DisclosureCard>
            <DisclosureRow
              label="Value"
              summary={valueSummary}
              highlighted={draft.valueText.trim().length > 0}
              isOpen={expanded === "value"}
              onPress={() => toggle("value")}
              testID="template-value-row"
            />
            {expanded === "value" ? (
              <DisclosureBody gap="none">
                <CoinInput
                  amountText={draft.valueText}
                  onChangeAmountText={(valueText) => patchDraft({ valueText })}
                  currency={draft.valueCurrency}
                  onChangeCurrency={(valueCurrency) =>
                    patchDraft({ valueCurrency })
                  }
                  placeholder="Value"
                  testIdPrefix="template-value"
                />
              </DisclosureBody>
            ) : null}
            <CardDivider />
            <DisclosureRow
              label="Rarity"
              summary={draft.rarity}
              highlighted={draft.rarity !== "Common"}
              isOpen={expanded === "rarity"}
              onPress={() => toggle("rarity")}
              testID="template-rarity-row"
            />
            {expanded === "rarity" ? (
              <DisclosureBody gap="none">
                <RarityPicker
                  value={draft.rarity}
                  onChange={(rarity) => patchDraft({ rarity })}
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
              <CardActionRow
                label="Delete template"
                tone="destructive"
                disabled={submitting}
                onPress={handleDelete}
                testID="delete-template-button"
              />
            </DisclosureCard>
          </View>
        ) : null}

        {formError !== null ? (
          <ThemedText variant="caption" style={{ color: theme.colors.error }}>
            {formError}
          </ThemedText>
        ) : null}
      </KeyboardAwareScrollView>
      <FormFooter>
        <Button
          title={initialTemplate === null ? "Create" : "Save"}
          onPress={handleSave}
          testID="save-template-button"
          loading={submitting}
          disabled={submitting || draft.name.trim().length === 0}
          fullWidth
        />
      </FormFooter>
    </View>
  );
};

export default TemplateForm;
