import type { TagFilterToken } from "@/utils/inventoryFilter";
import type {
  InventorySortKey,
  InventorySortState,
} from "@/utils/inventorySort";
import { cycleInventorySort } from "@/utils/inventorySort";
import type { Dispatch } from "react";
import { useReducer } from "react";

export interface InventoryUiState {
  query: string;
  focused: boolean;
  tagFilters: TagFilterToken[];
  collapsed: Record<number, boolean>;
  expanded: Record<number, boolean>;
  sort: InventorySortState | null;
}

export type InventoryUiAction =
  | { type: "SET_QUERY"; query: string }
  | { type: "SET_FOCUSED"; focused: boolean }
  | { type: "TOGGLE_TAG"; tag: TagFilterToken }
  | { type: "REMOVE_TAG"; tag: TagFilterToken }
  | { type: "CLEAR_ALL" }
  | { type: "TOGGLE_COLLAPSE"; storageId: number; currentCollapsed: boolean }
  | { type: "TOGGLE_EXPAND"; storageId: number }
  | { type: "TOGGLE_SORT"; key: InventorySortKey };

const INITIAL_UI_STATE: InventoryUiState = {
  query: "",
  focused: false,
  tagFilters: [],
  collapsed: {},
  expanded: {},
  sort: null,
};

export const inventoryUiReducer = (
  state: InventoryUiState,
  action: InventoryUiAction,
): InventoryUiState => {
  switch (action.type) {
    case "SET_QUERY":
      return { ...state, query: action.query };
    case "SET_FOCUSED":
      return { ...state, focused: action.focused };
    case "TOGGLE_TAG":
      return {
        ...state,
        tagFilters: state.tagFilters.includes(action.tag)
          ? state.tagFilters.filter((tag) => tag !== action.tag)
          : [...state.tagFilters, action.tag],
      };
    case "REMOVE_TAG":
      return {
        ...state,
        tagFilters: state.tagFilters.filter((tag) => tag !== action.tag),
      };
    case "CLEAR_ALL":
      return { ...state, query: "", tagFilters: [] };
    case "TOGGLE_COLLAPSE":
      return {
        ...state,
        collapsed: {
          ...state.collapsed,
          [action.storageId]: !action.currentCollapsed,
        },
      };
    case "TOGGLE_EXPAND":
      return {
        ...state,
        expanded: {
          ...state.expanded,
          [action.storageId]: !state.expanded[action.storageId],
        },
      };
    case "TOGGLE_SORT":
      return { ...state, sort: cycleInventorySort(state.sort, action.key) };
  }
};

export const useInventoryUiState = (): [
  InventoryUiState,
  Dispatch<InventoryUiAction>,
] => useReducer(inventoryUiReducer, INITIAL_UI_STATE);
