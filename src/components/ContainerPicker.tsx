import { BadgeChip, ChipGroup } from "@/components/Basic/Badge";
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
    <ChipGroup>
      {containers.map((container) => (
        <BadgeChip
          key={`${testIdPrefix}-${container.storage_location_id}`}
          label={container.name}
          onPress={() => onSelect(container.storage_location_id)}
          selected={container.storage_location_id === selectedId}
          testID={`${testIdPrefix}-${container.storage_location_id}`}
        />
      ))}
    </ChipGroup>
  );
};

export default ContainerPicker;
