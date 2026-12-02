import type { Item, Storage } from "@/db/schema";
import type { TagFilterToken } from "@/utils/inventoryFilter";

export type InventoryRow =
  | {
      key: string;
      type: "all-items-header";
      itemCount: number;
      valueCopper: number;
    }
  | {
      key: string;
      type: "container-header";
      storage: Storage;
      itemCount: number;
      effectiveWeight: number;
      valueCopper: number;
      isCollapsed: boolean;
    }
  | {
      key: string;
      type: "item";
      item: Item;
      isLastItem: boolean;
      isCardEnd: boolean;
      containerName?: string;
    }
  | {
      key: string;
      type: "container-footer";
      storageId: number;
      remainingCount: number;
      nextPageCount: number;
      canCollapse: boolean;
    };

export interface ActiveTagChip {
  token: TagFilterToken;
  label: string;
}

export interface TagFilterChip {
  key: string;
  label: string;
  testID: string;
  value: TagFilterToken;
}
