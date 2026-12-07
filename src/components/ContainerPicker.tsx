import { ChipRadioGroup } from "@/components/Basic/Badge";
import ThemedText from "@/components/Basic/ThemedText";
import type { Storage } from "@/db/schema";

interface ContainerPickerProps {
  containers: readonly Storage[];
  selectedId: number | null;
  onSelect: (storageLocationId: number) => void;
  testIdPrefix: string;
  emptyText?: string;
}

/** Selectable container chips shared by the item detail and create-item flows. */
const ContainerPicker = ({
  containers,
  selectedId,
  onSelect,
  testIdPrefix,
  emptyText,
}: ContainerPickerProps) => {
  if (containers.length === 0) {
    return emptyText === undefined ? null : (
      <ThemedText variant="subhead">{emptyText}</ThemedText>
    );
  }

  return (
    <ChipRadioGroup
      options={containers.map((container) => ({
        value: container.storage_location_id,
        label: container.name,
      }))}
      value={selectedId}
      onChange={onSelect}
      testIdPrefix={testIdPrefix}
    />
  );
};

export default ContainerPicker;
