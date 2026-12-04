import Button from "@/components/Basic/Button";
import {
  CardDivider,
  DisclosureBody,
  DisclosureRow,
} from "@/components/Basic/DisclosureSection";
import Input from "@/components/Basic/Input";
import ThemedText, { InlineError } from "@/components/Basic/ThemedText";
import { spacing } from "@/constants/theme";
import type { Character } from "@/db/schema";
import { useState } from "react";
import { View } from "react-native";

type RowMode =
  | { kind: "idle" }
  | { kind: "renaming"; nameDraft: string }
  | { kind: "deleting"; confirmText: string };

interface CharacterManageRowProps {
  character: Character;
  index: number;
  isSelected: boolean;
  isExpanded: boolean;
  busy: boolean;
  actionError: string | null;
  actionSubmitting: boolean;
  onToggle: () => void;
  onSelect: () => void;
  onClearError: () => void;
  onRename: (nextName: string, onSuccess: () => void) => void;
  onDelete: () => void;
}

type CharacterManageBodyProps = Omit<
  CharacterManageRowProps,
  "index" | "isExpanded" | "onToggle"
>;

/**
 * Expanded row content. The row mode and its draft live here, so collapsing
 * this row (or opening another) unmounts the state instead of resetting it by
 * hand.
 */
const CharacterManageBody = (props: CharacterManageBodyProps) => {
  const { character, isSelected, busy, actionError, actionSubmitting } = props;
  const { onSelect, onClearError, onRename, onDelete } = props;
  const [mode, setMode] = useState<RowMode>({ kind: "idle" });

  const transitionTo = (next: RowMode) => {
    setMode(next);
    onClearError();
  };

  const submitRename = (nameDraft: string) => {
    const trimmed = nameDraft.trim();
    if (busy || trimmed.length === 0 || trimmed === character.name.trim()) {
      return;
    }
    onRename(trimmed, () => transitionTo({ kind: "idle" }));
  };

  if (mode.kind === "renaming") {
    return (
      <View style={{ gap: spacing.sm }}>
        <Input
          variant="inset"
          returnKeyType="done"
          value={mode.nameDraft}
          onChangeText={(nameDraft) => setMode({ kind: "renaming", nameDraft })}
          onSubmitEditing={() => submitRename(mode.nameDraft)}
          placeholder="Character Name"
          testID="character-rename-input"
        />
        <InlineError message={actionError} />
        <View style={{ flexDirection: "row", gap: spacing.sm }}>
          <Button
            title="Save"
            testID="character-rename-save"
            onPress={() => submitRename(mode.nameDraft)}
            loading={actionSubmitting}
            disabled={
              busy ||
              mode.nameDraft.trim().length === 0 ||
              mode.nameDraft.trim() === character.name.trim()
            }
          />
          <Button
            title="Cancel"
            variant="secondary"
            testID="character-rename-cancel"
            onPress={() => transitionTo({ kind: "idle" })}
            disabled={busy}
          />
        </View>
      </View>
    );
  }

  if (mode.kind === "deleting") {
    const canDelete =
      !busy && mode.confirmText.trim() === character.name.trim();

    return (
      <View style={{ gap: spacing.sm }}>
        <ThemedText variant="headline">Delete character?</ThemedText>
        <ThemedText variant="subhead">
          Type the character name to confirm.
        </ThemedText>
        <Input
          variant="inset"
          value={mode.confirmText}
          onChangeText={(confirmText) =>
            setMode({ kind: "deleting", confirmText })
          }
          placeholder={character.name}
          returnKeyType="done"
          onSubmitEditing={() => {
            if (canDelete) {
              onDelete();
            }
          }}
          testID="character-delete-confirm-input"
        />
        <InlineError message={actionError} />
        <Button
          title="Confirm Delete"
          variant="destructive"
          fullWidth
          testID="character-delete-confirm"
          loading={actionSubmitting}
          disabled={!canDelete}
          onPress={onDelete}
        />
        <Button
          title="Cancel"
          variant="secondary"
          fullWidth
          testID="character-delete-cancel"
          disabled={busy}
          onPress={() => transitionTo({ kind: "idle" })}
        />
      </View>
    );
  }

  return (
    <View style={{ gap: spacing.sm }}>
      {!isSelected && (
        <Button
          title="Set Active"
          variant="secondary"
          fullWidth
          testID="select-character-button"
          disabled={busy}
          onPress={onSelect}
        />
      )}
      <Button
        title="Rename Character"
        variant="secondary"
        fullWidth
        testID="rename-character-button"
        disabled={busy}
        onPress={() =>
          transitionTo({ kind: "renaming", nameDraft: character.name })
        }
      />
      <Button
        title="Delete Character"
        variant="destructiveOutline"
        fullWidth
        testID="delete-character-button"
        disabled={busy}
        onPress={() => transitionTo({ kind: "deleting", confirmText: "" })}
      />
    </View>
  );
};

const CharacterManageRow = ({
  index,
  isExpanded,
  onToggle,
  ...bodyProps
}: CharacterManageRowProps) => (
  <View>
    {index > 0 ? <CardDivider /> : null}
    <DisclosureRow
      label={bodyProps.character.name}
      summary={bodyProps.isSelected ? "Active" : ""}
      highlighted={bodyProps.isSelected}
      isOpen={isExpanded}
      onPress={onToggle}
      testID={`manage-character-row-${bodyProps.character.character_id}`}
    />
    {isExpanded ? (
      <DisclosureBody gap="sm">
        <CharacterManageBody {...bodyProps} />
      </DisclosureBody>
    ) : null}
  </View>
);

export default CharacterManageRow;
