import Button from "@/components/Basic/Button";
import { Section } from "@/components/Basic/DisclosureSection";
import Input from "@/components/Basic/Input";
import { Page, PageScroll } from "@/components/Basic/Page";
import ThemedText, { InlineError } from "@/components/Basic/ThemedText";
import {
  MAX_RARITY_NAME_LENGTH,
  RARITY_SWATCHES,
  type RarityColorKey,
  resolveRarityToken,
} from "@/constants/rarity";
import { layout, radius, spacing } from "@/constants/theme";
import { useDatabase } from "@/db/DatabaseProvider";
import {
  addRarity,
  deleteRarity,
  RarityValidationErrorException,
  updateRarity,
} from "@/db/repositories";
import type { RarityDefinition } from "@/db/schema";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { useCharacterContainers } from "@/hooks/useCharacterContainers";
import { useCharacterItems } from "@/hooks/useCharacterItems";
import { useCharacterRarities } from "@/hooks/useCharacterRarities";
import { useSelectedCharacter } from "@/stores/CharacterContext";
import { useTheme } from "@/stores/ThemeContext";
import { parseIdParam } from "@/utils/params";
import {
  countRarityUsage,
  RARITY_LOAD_ERROR,
  type RarityValidationError,
  validateRarityInput,
} from "@/utils/rarity";
import { formatCount } from "@/utils/text";
import { AntDesign } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Alert, Keyboard, Pressable, StyleSheet, View } from "react-native";

/** Form copy for a rarity validation error. */
const rarityValidationMessage = (error: RarityValidationError): string => {
  switch (error.code) {
    case "name_required":
      return "Name is required";
    case "name_too_long":
      return `Up to ${MAX_RARITY_NAME_LENGTH} characters`;
    case "name_taken":
      return "Name already used";
    case "color_invalid":
      return "Pick a color";
    default:
      return "Failed to save rarity.";
  }
};

const defaultColor = (
  rarities: readonly RarityDefinition[],
): RarityColorKey => {
  const used = new Set(rarities.map((rarity) => rarity.color));
  return (
    RARITY_SWATCHES.find((swatch) => !used.has(swatch.key))?.key ?? "neutral"
  );
};

const RarityFormPage = () => {
  const { rarityId } = useLocalSearchParams<{ rarityId?: string }>();
  const parsedId = parseIdParam(rarityId);
  const character = useSelectedCharacter();
  const { rarities, isReady, error } = useCharacterRarities(character.id);
  const title = rarityId === undefined ? "New rarity" : "Edit rarity";

  if (rarityId !== undefined && parsedId === null) {
    return <Page title={title}>{null}</Page>;
  }

  if (error !== undefined) {
    return (
      <Page title={title}>
        <PageScroll>
          <ThemedText variant="body">{RARITY_LOAD_ERROR}</ThemedText>
        </PageScroll>
      </Page>
    );
  }

  const editing =
    isReady && parsedId !== null
      ? (rarities.find((rarity) => rarity.rarity_id === parsedId) ?? null)
      : null;

  return (
    <Page title={title}>
      {isReady && (parsedId === null || editing !== null) ? (
        <RarityForm
          key={`${character.id}-${parsedId ?? "new"}`}
          characterId={character.id}
          rarities={rarities}
          editing={editing}
        />
      ) : null}
    </Page>
  );
};

interface RarityFormProps {
  characterId: number;
  rarities: readonly RarityDefinition[];
  editing: RarityDefinition | null;
}

const RarityForm = ({ characterId, rarities, editing }: RarityFormProps) => {
  const theme = useTheme();
  const db = useDatabase();
  const items = useCharacterItems(characterId);
  const containers = useCharacterContainers(characterId);
  const [name, setName] = useState(editing?.name ?? "");
  const [color, setColor] = useState<string>(
    () => editing?.color ?? defaultColor(rarities),
  );
  const action = useAsyncAction<"save" | "delete">({
    keepBusyOnSuccess: true,
  });

  const input = { name, color };
  const result = validateRarityInput(
    rarities,
    editing?.rarity_id ?? null,
    input,
  );
  // On Add, an untouched name shouldn't raise its own error.
  const pendingEmptyName =
    !result.ok &&
    editing === null &&
    result.error.code === "name_required" &&
    name.trim().length === 0;
  const validationMessage =
    !result.ok && !pendingEmptyName
      ? rarityValidationMessage(result.error)
      : null;

  const selectedToken = resolveRarityToken(
    color,
    theme.resolvedMode,
    theme.colors,
  );

  const rarityError =
    (fallback: string) =>
    (err: unknown): string =>
      err instanceof RarityValidationErrorException
        ? rarityValidationMessage(err.error)
        : fallback;

  const save = () => {
    if (!result.ok || action.submitting) {
      return;
    }

    Keyboard.dismiss();
    void action.run(
      async () => {
        if (editing === null) {
          await addRarity(db, characterId, input);
        } else {
          await updateRarity(db, characterId, editing.rarity_id, input);
        }
        router.back();
      },
      rarityError("Failed to save rarity."),
      "save",
    );
  };

  const performDelete = () => {
    if (editing === null || action.submitting) {
      return;
    }

    void action.run(
      async () => {
        await deleteRarity(db, characterId, editing.rarity_id);
        router.back();
      },
      rarityError("Failed to delete rarity."),
      "delete",
    );
  };

  const usageReady =
    items.isReady &&
    items.error === undefined &&
    containers.isReady &&
    containers.error === undefined;

  const confirmDelete = () => {
    if (editing === null || action.submitting || !usageReady) {
      return;
    }

    const { itemCount, containerCount } = countRarityUsage(
      editing.rarity_id,
      items.data,
      containers.data,
    );
    if (itemCount === 0 && containerCount === 0) {
      performDelete();
      return;
    }

    const affected = [
      itemCount > 0 ? formatCount(itemCount, "item") : null,
      containerCount > 0 ? formatCount(containerCount, "container") : null,
    ]
      .filter((part) => part !== null)
      .join(" and ");
    const pronoun = itemCount + containerCount === 1 ? "its" : "their";
    Alert.alert(
      `Delete ${editing.name}?`,
      `${affected} will have ${pronoun} rarity cleared.`,
      [
        { text: "Cancel", style: "cancel" },
        { text: "Delete", style: "destructive", onPress: performDelete },
      ],
    );
  };

  return (
    <PageScroll
      footer={
        <Button
          title={editing === null ? "Add Rarity" : "Save"}
          onPress={save}
          disabled={!result.ok || action.submitting}
          loading={action.isLoading("save")}
          testID="rarity-save-button"
          fullWidth
        />
      }
    >
      <Input
        placeholder="Name"
        value={name}
        onChangeText={(value) => {
          action.clearError();
          setName(value);
        }}
        maxLength={MAX_RARITY_NAME_LENGTH}
        returnKeyType="done"
        testID="rarity-name-input"
      />

      <Section label="Color" gap="sm">
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel="Color"
          style={styles.swatchGrid}
        >
          {RARITY_SWATCHES.map((swatch) => {
            const token = resolveRarityToken(
              swatch.key,
              theme.resolvedMode,
              theme.colors,
            );
            const selected = swatch.key === color;
            return (
              <Pressable
                key={swatch.key}
                accessibilityRole="radio"
                accessibilityLabel={swatch.label}
                accessibilityState={{ selected }}
                onPress={() => {
                  action.clearError();
                  setColor(swatch.key);
                }}
                testID={`rarity-color-${swatch.key}`}
                style={({ pressed }) => [
                  styles.swatchTarget,
                  pressed && { opacity: theme.opacity.pressed },
                ]}
              >
                <View style={[styles.swatch, { backgroundColor: token.color }]}>
                  {selected ? (
                    <AntDesign
                      name="check"
                      size={layout.icon.md}
                      color={token.textColor}
                      importantForAccessibility="no"
                      accessibilityElementsHidden
                    />
                  ) : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      </Section>

      <Section label="Preview" gap="sm">
        <View
          style={[styles.previewChip, { backgroundColor: selectedToken.color }]}
        >
          <ThemedText
            variant="subhead"
            numberOfLines={1}
            style={[styles.previewLabel, { color: selectedToken.textColor }]}
          >
            {name.trim() || "Preview"}
          </ThemedText>
        </View>
      </Section>

      <InlineError message={action.error ?? validationMessage} />

      {editing !== null ? (
        <Button
          title="Delete Rarity"
          variant="destructiveOutline"
          onPress={confirmDelete}
          disabled={action.submitting || !usageReady}
          loading={action.isLoading("delete")}
          testID="rarity-delete-button"
          fullWidth
        />
      ) : null}
    </PageScroll>
  );
};

// Off-grid 32pt swatch inside a 44pt touch target.
const SWATCH_SIZE = 32;

const styles = StyleSheet.create({
  swatchGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs,
  },
  swatchTarget: {
    minWidth: layout.touchMin,
    minHeight: layout.touchMin,
    alignItems: "center",
    justifyContent: "center",
  },
  swatch: {
    width: SWATCH_SIZE,
    height: SWATCH_SIZE,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  previewChip: {
    alignSelf: "flex-start",
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  previewLabel: {
    fontWeight: "600",
  },
});

export default RarityFormPage;
