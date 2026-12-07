import type { Storage } from "@/db/schema";

/**
 * Picks the container an add flow should target: the caller's selection when
 * it still exists, else the first carried container, then the first container,
 * then none.
 */
export const resolveContainerId = (
  containers: readonly Storage[],
  selectedId: number | null,
): number | null => {
  if (
    selectedId !== null &&
    containers.some((container) => container.storage_location_id === selectedId)
  ) {
    return selectedId;
  }
  return (
    (containers.find((container) => container.carrying) ?? containers[0])
      ?.storage_location_id ?? null
  );
};
