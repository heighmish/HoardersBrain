import AppHeader from "@/components/Basic/AppHeader";
import { BadgeChip } from "@/components/Basic/Badge";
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
import {
  createTemplateDraft,
  formatValueSummary,
  normalizeTemplateTagNames,
  parseTemplateDraft,
  resolveTemplateTagIds,
  templateMatchesDraft,
} from "@/utils/itemTemplates";
import type { TemplateDraft } from "@/utils/itemTemplates";
import { stepDecimalText } from "@/utils/numbers";
import { parseIdParam } from "@/utils/params";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Keyboard, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";

type ExpandedSection = "value" | "rarity" | null;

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
  const {
    submitting,
    error: actionError,
    run,
  } = useAsyncAction({
    keepBusyOnSuccess: true,
  });

  const [draft, setDraft] = useState<TemplateDraft>(() =>
    createTemplateDraft(initialTemplate),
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

  const removeTagName = (tagName: string) => {
    const key = tagName.trim().toLowerCase();
    patchDraft({
      tagNames: draft.tagNames.filter(
        (existing) => existing.trim().toLowerCase() !== key,
      ),
    });
  };

  const toggle = (section: Exclude<ExpandedSection, null>) =>
    setExpanded((prev) => (prev === section ? null : section));

  const parsedDraft = parseTemplateDraft(draft);
  const selectedTagIds = resolveTemplateTagIds(draft.tagNames, allTags);

  const availableTagKeys = new Set(
    allTags.map((tag) => tag.name.trim().toLowerCase()),
  );
  const unmatchedTagNames = draft.tagNames.filter(
    (tagName) => !availableTagKeys.has(tagName.trim().toLowerCase()),
  );

  const isDirty =
    initialTemplate !== null &&
    (!parsedDraft.ok ||
      !templateMatchesDraft(initialTemplate, {
        name: parsedDraft.value.name,
        description: parsedDraft.value.description ?? "",
        weight: parsedDraft.value.weight,
        rarity: parsedDraft.value.rarity,
        value: parsedDraft.value.value,
        valueCurrency: parsedDraft.value.value_currency ?? "gp",
        tagNames: parsedDraft.value.default_tags,
      }));

  const submit = () => {
    const parsed = parseTemplateDraft(draft);
    if (!parsed.ok) {
      setValidationError(parsed.error);
      return;
    }
    if (initialTemplate !== null && !isDirty) {
      return;
    }

    setValidationError(null);
    Keyboard.dismiss();

    void run(async () => {
      if (initialTemplate === null) {
        await createItemTemplate(db, parsed.value);
      } else {
        await updateItemTemplate(db, initialTemplate.template_id, parsed.value);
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

  const valueSummary = formatValueSummary(draft.valueText, draft.valueCurrency);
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
          onPress={submit}
          testID="save-template-button"
          loading={submitting}
          disabled={
            submitting ||
            draft.name.trim().length === 0 ||
            (initialTemplate !== null && !isDirty)
          }
          fullWidth
        />
      </FormFooter>
    </View>
  );
};

export default TemplateForm;
