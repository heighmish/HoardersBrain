import { ChipRadioGroup } from "@/components/Basic/Badge";
import Button from "@/components/Basic/Button";
import { DisclosureCard, Section } from "@/components/Basic/DisclosureSection";
import IconButton from "@/components/Basic/IconButton";
import Input from "@/components/Basic/Input";
import ThemedText, { InlineError } from "@/components/Basic/ThemedText";
import type { EncumbranceTone } from "@/constants/databaseTypes";
import { DEFAULT_ENCUMBRANCE_BANDS } from "@/constants/encumbrance";
import { layout, spacing } from "@/constants/theme";
import { useTheme } from "@/stores/ThemeContext";
import {
  ENCUMBRANCE_TONE_OPTIONS,
  type EncumbranceBandLike,
  formatWeight,
  MAX_ENCUMBRANCE_BANDS,
  validateEncumbranceBands,
} from "@/utils/encumbrance";
import { parseStrictNonNegative } from "@/utils/numbers";
import { AntDesign } from "@expo/vector-icons";
import React, { useReducer } from "react";
import { StyleSheet, View } from "react-native";

const PERCENT_INPUT_WIDTH = 92;

interface BandDraft {
  id: number;
  label: string;
  percentText: string;
  tone: EncumbranceTone;
}

type BandPatch = Partial<Pick<BandDraft, "label" | "percentText" | "tone">>;

interface BandsState {
  items: BandDraft[];
  nextId: number;
}

type BandsAction =
  | { type: "UPDATE"; id: number; patch: BandPatch }
  | { type: "REMOVE"; id: number }
  | { type: "ADD" }
  | { type: "RESET_DEFAULTS" };

const formatExactPercent = (ratio: number): string =>
  String(Number((ratio * 100).toPrecision(12)));

const toBandDrafts = (source: readonly EncumbranceBandLike[]): BandsState => {
  const items = source.map((band, index) => ({
    id: index + 1,
    label: band.label,
    percentText: formatExactPercent(band.threshold_ratio),
    tone: band.tone,
  }));
  return { items, nextId: items.length + 1 };
};

// The first row is the fixed 0% base band: it cannot be removed or re-thresholded.
const draftPercent = (draft: BandDraft, index: number): number | null =>
  index === 0 ? 0 : parseStrictNonNegative(draft.percentText);

const nextThresholdPercent = (items: readonly BandDraft[]): string => {
  let highest = 0;
  for (const [index, item] of items.entries()) {
    const parsed = draftPercent(item, index);
    if (parsed !== null && parsed > highest) {
      highest = parsed;
    }
  }
  return String(highest === 0 ? 100 : Math.round(highest + 50));
};

const bandsReducer = (state: BandsState, action: BandsAction): BandsState => {
  switch (action.type) {
    case "UPDATE": {
      const target = state.items.find((item) => item.id === action.id);
      const keys = Object.keys(action.patch) as (keyof BandPatch)[];
      if (
        target === undefined ||
        keys.every((key) => target[key] === action.patch[key])
      ) {
        return state;
      }
      return {
        ...state,
        items: state.items.map((item) =>
          item.id === action.id ? { ...item, ...action.patch } : item,
        ),
      };
    }
    case "REMOVE": {
      const index = state.items.findIndex((item) => item.id === action.id);
      if (index <= 0) {
        return state;
      }
      return {
        ...state,
        items: state.items.filter((item) => item.id !== action.id),
      };
    }
    case "ADD": {
      if (state.items.length >= MAX_ENCUMBRANCE_BANDS) {
        return state;
      }
      const nextBand: BandDraft = {
        id: state.nextId,
        label: `Band ${state.items.length + 1}`,
        percentText: nextThresholdPercent(state.items),
        tone: "warning",
      };
      return {
        items: [...state.items, nextBand],
        nextId: state.nextId + 1,
      };
    }
    case "RESET_DEFAULTS":
      return toBandDrafts(DEFAULT_ENCUMBRANCE_BANDS);
  }
};

const validateDraftBands = (drafts: readonly BandDraft[]) => {
  const parsed: EncumbranceBandLike[] = [];
  for (const [index, draft] of drafts.entries()) {
    const percent = draftPercent(draft, index);
    if (percent === null) {
      return {
        ok: false as const,
        error: "Enter a threshold percentage of 0 or greater.",
      };
    }
    parsed.push({
      label: draft.label,
      threshold_ratio: percent / 100,
      tone: draft.tone,
    });
  }
  return validateEncumbranceBands(parsed);
};

/** Draft state for the band editor, seeded once from the character's saved bands. */
export const useEncumbranceBandsDraft = (
  initialBands: readonly EncumbranceBandLike[],
) => {
  const [state, dispatch] = useReducer(
    bandsReducer,
    initialBands,
    toBandDrafts,
  );
  return { state, dispatch, validation: validateDraftBands(state.items) };
};

type EncumbranceBandsDraft = ReturnType<typeof useEncumbranceBandsDraft>;

interface EncumbranceBandsEditorProps {
  draft: EncumbranceBandsDraft;
  effectiveMax: number | null;
}

export const EncumbranceBandsEditor: React.FC<EncumbranceBandsEditorProps> = ({
  draft: { state, dispatch, validation },
  effectiveMax,
}) => {
  const theme = useTheme();

  const toneOptions = ENCUMBRANCE_TONE_OPTIONS.map((option) => ({
    value: option.value,
    label: option.label,
    color: theme.colors[option.value],
    textColor: theme.colors.accentText,
  }));

  return (
    <Section label="Encumbrance bands" gap="sm">
      <DisclosureCard divided>
        {state.items.map((band, index) => {
          const isBase = index === 0;
          const parsedPercent = draftPercent(band, index);
          const previewWeight =
            effectiveMax !== null && parsedPercent !== null
              ? formatWeight((parsedPercent / 100) * effectiveMax)
              : null;

          return (
            <View
              key={band.id}
              style={styles.bandRow}
              testID={`encumbrance-band-row-${index}`}
            >
              <View style={styles.bandHeader}>
                <Input
                  variant="inset"
                  value={band.label}
                  onChangeText={(label) =>
                    dispatch({ type: "UPDATE", id: band.id, patch: { label } })
                  }
                  placeholder="Band label"
                  accessibilityLabel={`Band ${index + 1} label`}
                  testID={`encumbrance-band-label-${index}`}
                  style={styles.bandLabelInput}
                />
                {!isBase ? (
                  <IconButton
                    accessibilityLabel={`Remove ${band.label.trim() || `band ${index + 1}`}`}
                    onPress={() => dispatch({ type: "REMOVE", id: band.id })}
                    testID={`encumbrance-band-remove-${index}`}
                  >
                    <AntDesign
                      name="close"
                      size={layout.icon.md}
                      color={theme.colors.textMuted}
                    />
                  </IconButton>
                ) : null}
              </View>

              <View style={styles.thresholdRow}>
                <ThemedText variant="subhead">Starts at</ThemedText>
                {isBase ? (
                  <ThemedText variant="body" tabularNums>
                    0%
                  </ThemedText>
                ) : (
                  <View style={styles.percentField}>
                    <Input
                      variant="inset"
                      keyboardType="decimal-pad"
                      value={band.percentText}
                      onChangeText={(percentText) =>
                        dispatch({
                          type: "UPDATE",
                          id: band.id,
                          patch: { percentText },
                        })
                      }
                      placeholder="100"
                      accessibilityLabel={`Band ${index + 1} threshold percent`}
                      testID={`encumbrance-band-threshold-${index}`}
                      style={styles.percentInput}
                    />
                    <ThemedText variant="body">%</ThemedText>
                  </View>
                )}
                {previewWeight !== null ? (
                  <ThemedText variant="caption" tabularNums>
                    ≥ {previewWeight}
                  </ThemedText>
                ) : null}
              </View>

              <ChipRadioGroup
                options={toneOptions}
                value={band.tone}
                onChange={(tone) =>
                  dispatch({ type: "UPDATE", id: band.id, patch: { tone } })
                }
                accessibilityLabel={`${band.label.trim() || `Band ${index + 1}`} tone`}
                testIdPrefix={`encumbrance-band-tone-${index}`}
              />
            </View>
          );
        })}
      </DisclosureCard>

      <InlineError
        message={validation.ok ? null : validation.error}
        testID="encumbrance-bands-error"
      />

      <View style={styles.bandActions}>
        <Button
          title="Add band"
          variant="secondary"
          size="sm"
          onPress={() => dispatch({ type: "ADD" })}
          disabled={state.items.length >= MAX_ENCUMBRANCE_BANDS}
          testID="encumbrance-band-add"
        />
        <Button
          title="Reset defaults"
          variant="secondary"
          size="sm"
          onPress={() => dispatch({ type: "RESET_DEFAULTS" })}
          testID="encumbrance-bands-reset"
        />
      </View>
    </Section>
  );
};

const styles = StyleSheet.create({
  bandRow: {
    padding: spacing.md,
    gap: spacing.sm,
  },
  bandHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  bandLabelInput: {
    flex: 1,
  },
  thresholdRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  percentField: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  percentInput: {
    width: PERCENT_INPUT_WIDTH,
  },
  bandActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
});
