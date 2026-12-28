import Button from "@/components/Basic/Button";
import { DisclosureCard } from "@/components/Basic/DisclosureSection";
import ListRow from "@/components/Basic/ListRow";
import SheetContainer from "@/components/Basic/SheetContainer";
import ThemedText from "@/components/Basic/ThemedText";
import { useActiveCharacters } from "@/hooks/useActiveCharacters";
import { useCharacterContext } from "@/stores/CharacterContext";
import { router } from "expo-router";

const ChangeCharacterSheet = () => {
  const characters = useActiveCharacters();
  const { state, selectCharacter, clearCharacter } = useCharacterContext();

  const closeSheet = () => {
    router.back();
  };

  if (characters.error) {
    return (
      <SheetContainer title="Characters" onClose={closeSheet}>
        <ThemedText variant="body">Failed to load characters</ThemedText>
      </SheetContainer>
    );
  }

  if (!characters.isReady) {
    return null;
  }

  return (
    <SheetContainer title="Characters" onClose={closeSheet}>
      <DisclosureCard background="background" divided>
        {characters.data.map((item) => {
          const isSelected =
            state.status === "characterSelected" &&
            state.character.id === item.character_id;

          return (
            <ListRow
              key={item.character_id}
              title={item.name}
              selected={isSelected}
              onPress={() => {
                selectCharacter({
                  id: item.character_id,
                  name: item.name,
                });
                router.back();
              }}
              testID={`character-row-${item.character_id}`}
            />
          );
        })}
      </DisclosureCard>

      <Button
        title="Create new character"
        variant="secondary"
        fullWidth
        onPress={() => {
          clearCharacter();
          router.replace("/");
        }}
        testID="create-new-character-button"
      />
    </SheetContainer>
  );
};

export default ChangeCharacterSheet;
