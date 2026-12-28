import Button from "@/components/Basic/Button";
import { DisclosureCard } from "@/components/Basic/DisclosureSection";
import Input from "@/components/Basic/Input";
import ListRow from "@/components/Basic/ListRow";
import SheetContainer from "@/components/Basic/SheetContainer";
import ThemedText, { InlineError } from "@/components/Basic/ThemedText";
import { spacing } from "@/constants/theme";
import { useDatabase } from "@/db/DatabaseProvider";
import { softDeleteStorageContainer } from "@/db/repositories";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { useContainer } from "@/hooks/useContainer";
import { parseIdParam } from "@/utils/params";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

const ContainerMenuSheet = () => {
  const { storageId } = useLocalSearchParams<{ storageId?: string }>();
  const parsed = parseIdParam(storageId);

  if (parsed === null) {
    return null;
  }

  return <SheetContent storageId={parsed} />;
};

type MenuStep =
  { kind: "menu" } | { kind: "confirmingDelete"; confirmText: string };

const SheetContent = ({ storageId }: { storageId: number }) => {
  const db = useDatabase();
  const [step, setStep] = useState<MenuStep>({ kind: "menu" });
  const { submitting, error, run, clearError } = useAsyncAction({
    keepBusyOnSuccess: true,
  });

  const storage = useContainer(storageId);

  if (storage.status === "error") {
    return (
      <SheetContainer>
        <ThemedText variant="body">Failed to load storage container</ThemedText>
        <Button
          title="Close"
          variant="secondary"
          onPress={() => router.dismiss()}
          testID="container-menu-close-button"
        />
      </SheetContainer>
    );
  }

  if (storage.status !== "ready") {
    return null;
  }

  const container = storage.data;

  const closeSheet = () => {
    router.dismiss();
  };

  const nameMatches =
    step.kind === "confirmingDelete" &&
    step.confirmText.trim() === container.name.trim();

  const deleteContainer = () => {
    if (!nameMatches) {
      return;
    }

    run(async () => {
      await softDeleteStorageContainer(db, container.storage_location_id);
      closeSheet();
    }, "Failed to delete container.");
  };

  if (step.kind === "confirmingDelete") {
    const canDelete = !submitting && nameMatches;

    return (
      <SheetContainer title="Delete container?" onClose={closeSheet}>
        <ThemedText variant="subhead">
          Type the container name to confirm.
        </ThemedText>
        <Input
          variant="inset"
          value={step.confirmText}
          onChangeText={(confirmText) =>
            setStep({ kind: "confirmingDelete", confirmText })
          }
          placeholder={container.name}
          returnKeyType="done"
          onSubmitEditing={() => {
            if (canDelete) {
              deleteContainer();
            }
          }}
          testID="delete-confirm-input"
        />
        <InlineError message={error} />
        <View style={{ flexDirection: "row", gap: spacing.sm }}>
          <Button
            title="Delete"
            variant="destructive"
            onPress={deleteContainer}
            loading={submitting}
            disabled={!canDelete}
            testID="delete-confirm-button"
          />
          <Button
            title="Cancel"
            variant="secondary"
            disabled={submitting}
            onPress={() => {
              clearError();
              setStep({ kind: "menu" });
            }}
            testID="delete-cancel-button"
          />
        </View>
      </SheetContainer>
    );
  }

  return (
    <SheetContainer title={container.name} onClose={closeSheet}>
      <DisclosureCard background="background" divided>
        <ListRow
          title="Edit"
          onPress={() => {
            closeSheet();
            router.push({
              pathname: "/CreateStorageForm",
              params: {
                storageId: container.storage_location_id,
              },
            });
          }}
          testID={`container-edit-action-${container.storage_location_id}`}
        />
        <ListRow
          title="Delete"
          destructive
          onPress={() => setStep({ kind: "confirmingDelete", confirmText: "" })}
          testID={`container-delete-action-${container.storage_location_id}`}
        />
      </DisclosureCard>
    </SheetContainer>
  );
};

export default ContainerMenuSheet;
