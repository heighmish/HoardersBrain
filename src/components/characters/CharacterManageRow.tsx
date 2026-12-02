import Button from "@/components/Basic/Button";
import {
  CardDivider,
  DisclosureBody,
  DisclosureRow,
} from "@/components/Basic/DisclosureSection";
import Input from "@/components/Basic/Input";
import ThemedText from "@/components/Basic/ThemedText";
import type { Character } from "@/db/schema";
import { useTheme } from "@/stores/ThemeContext";
import { useState } from "react";
import { View } from "react-native";

type ManagementMode = "none" | "renaming" | "deleting";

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
 * Expanded row content. `mode` and the input text live here, so collapsing this
 * row (or opening another) unmounts the state instead of resetting it by hand.
 */
const CharacterManageBody = (props: CharacterManageBodyProps) => {
  const { character, isSelected, busy, actionError, actionSubmitting } = props;
  const { onSelect, onClearError, onRename, onDelete } = props;
  const theme = useTheme();
  const [mode, setMode] = useState<ManagementMode>("none");
  const [inputText, setInputText] = useState("");

  const enterMode = (next: ManagementMode, text: string) => {
    setMode(next);
    setInputText(text);
    onClearError();
  };

  if (mode === "renaming") {
    return (
      <View style={{ gap: theme.spacing.sm }}>
        <Input
          value={inputText}
          onChangeText={setInputText}
          placeholder="Character Name"
          testID="character-rename-input"
          style={{ backgroundColor: theme.colors.background }}
        />
        {actionError !== null && (
          <ThemedText variant="caption" style={{ color: theme.colors.error }}>
            {actionError}
          </ThemedText>
        )}
        <View style={{ flexDirection: "row", gap: theme.spacing.sm }}>
          <Button
            title="Save"
            testID="character-rename-save"
            onPress={() =>
              onRename(inputText.trim(), () => enterMode("none", ""))
            }
            loading={actionSubmitting}
            disabled={
              busy ||
              inputText.trim().length === 0 ||
              inputText.trim() === character.name.trim()
            }
          />
          <Button
            title="Cancel"
            variant="secondary"
            testID="character-rename-cancel"
            onPress={() => enterMode("none", "")}
            disabled={busy}
          />
        </View>
      </View>
    );
  }

  if (mode === "deleting") {
    return (
      <View style={{ gap: theme.spacing.sm }}>
        <ThemedText variant="headline">Delete character?</ThemedText>
        <ThemedText variant="subhead">
          Type the character name to confirm.
        </ThemedText>
        <Input
          value={inputText}
          onChangeText={setInputText}
          placeholder={character.name}
          testID="character-delete-confirm-input"
          style={{ backgroundColor: theme.colors.background }}
        />
        {actionError !== null && (
          <ThemedText variant="caption" style={{ color: theme.colors.error }}>
            {actionError}
          </ThemedText>
        )}
        <Button
          title="Confirm Delete"
          testID="character-delete-confirm"
          fullWidth
          onPress={onDelete}
          loading={actionSubmitting}
          disabled={busy || inputText.trim() !== character.name.trim()}
        />
        <Button
          title="Cancel"
          variant="secondary"
          testID="character-delete-cancel"
          fullWidth
          onPress={() => enterMode("none", "")}
          disabled={busy}
        />
      </View>
    );
  }

  return (
    <View style={{ gap: theme.spacing.sm }}>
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
        onPress={() => enterMode("renaming", character.name)}
      />
      <Button
        title="Delete Character"
        variant="secondary"
        fullWidth
        style={{ borderColor: theme.colors.error }}
        testID="delete-character-button"
        disabled={busy}
        onPress={() => enterMode("deleting", "")}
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
