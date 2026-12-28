import Button from "@/components/Basic/Button";
import { BoundedIntStepper } from "@/components/Basic/NumericInput";
import SegmentedControl from "@/components/Basic/SegmentedControl";
import ThemedText from "@/components/Basic/ThemedText";
import ContainerPicker from "@/components/ContainerPicker";
import { spacing } from "@/constants/theme";
import type { Item, Storage } from "@/db/schema";
import type { PositiveInt } from "@/utils/numbers";
import { parsePositiveInt } from "@/utils/numbers";
import { useReducer } from "react";
import { View } from "react-native";

type ContainerActionState =
  | { mode: "all" }
  | { mode: "split"; amountText: string; destinationId: number | null };

type ContainerAction =
  | { type: "ENTER_ALL" }
  | { type: "ENTER_SPLIT" }
  | { type: "SET_AMOUNT"; text: string }
  | { type: "SET_DESTINATION"; destinationId: number };

const maxSplitFor = (quantity: number) => (quantity > 1 ? quantity - 1 : 1);

const containerReducer = (
  state: ContainerActionState,
  action: ContainerAction,
): ContainerActionState => {
  switch (action.type) {
    case "ENTER_ALL":
      return state.mode === "all" ? state : { mode: "all" };
    case "ENTER_SPLIT":
      return state.mode === "split"
        ? state
        : { mode: "split", amountText: "1", destinationId: null };
    case "SET_AMOUNT":
      return state.mode === "split"
        ? { ...state, amountText: action.text }
        : state;
    case "SET_DESTINATION":
      return state.mode === "split"
        ? { ...state, destinationId: action.destinationId }
        : state;
  }
};

interface ItemContainerSectionProps {
  item: Item;
  containers: Storage[];
  busy: boolean;
  splitLoading: boolean;
  onMoveTo: (destinationId: number) => void;
  onSplit: (amount: PositiveInt, destinationId: number) => Promise<boolean>;
}

/** Expanded body of the Container disclosure row: move-all chips or split. */
const ItemContainerSection = ({
  item,
  containers,
  busy,
  splitLoading,
  onMoveTo,
  onSplit,
}: ItemContainerSectionProps) => {
  const [state, dispatch] = useReducer(containerReducer, { mode: "all" });

  const otherContainers = containers.filter(
    (container) => container.storage_location_id !== item.storage_location_id,
  );
  const maxSplit = Math.max(1, item.quantity - 1);
  const rawSplitAmountText = state.mode === "split" ? state.amountText : "1";
  const splitAmountText =
    Number.parseInt(rawSplitAmountText, 10) > maxSplit
      ? String(maxSplit)
      : rawSplitAmountText;
  const splitDestinationId =
    state.mode === "split" ? state.destinationId : null;
  const parsedSplitAmount = parsePositiveInt(splitAmountText);
  const splitAmountValid =
    parsedSplitAmount !== null && parsedSplitAmount <= item.quantity - 1;
  const splitMode =
    state.mode === "split" && item.quantity > 1 && otherContainers.length > 0;
  const validSplitDestinationId = otherContainers.some(
    (container) => container.storage_location_id === splitDestinationId,
  )
    ? splitDestinationId
    : null;

  const handleSplit = () => {
    if (
      !splitAmountValid ||
      parsedSplitAmount === null ||
      validSplitDestinationId === null
    ) {
      return;
    }
    void onSplit(parsedSplitAmount, validSplitDestinationId).then((split) => {
      if (split) {
        dispatch({ type: "ENTER_ALL" });
      }
    });
  };

  return (
    <>
      {item.quantity > 1 && otherContainers.length > 0 ? (
        <SegmentedControl
          options={[
            { value: "all", label: `Move all (${item.quantity})` },
            { value: "split", label: "Split stack" },
          ]}
          value={state.mode}
          onChange={(mode) =>
            dispatch({ type: mode === "all" ? "ENTER_ALL" : "ENTER_SPLIT" })
          }
          accessibilityLabel="Move mode"
          testIdPrefix="move-mode"
          variant="inset"
        />
      ) : null}
      {splitMode ? (
        <View style={{ gap: spacing.sm }}>
          <BoundedIntStepper
            label="Split quantity"
            value={splitAmountText}
            max={maxSplitFor(item.quantity)}
            variant="inset"
            onChange={(text) => dispatch({ type: "SET_AMOUNT", text })}
            testID="split-amount-input"
          />
          <ThemedText variant="footnote">
            {`Choose 1 to ${item.quantity - 1}`}
          </ThemedText>
          <ContainerPicker
            containers={otherContainers}
            selectedId={splitDestinationId}
            onSelect={(destinationId) =>
              dispatch({ type: "SET_DESTINATION", destinationId })
            }
            testIdPrefix="split-destination"
          />
          <Button
            title="Split"
            size="sm"
            testID="confirm-split-button"
            onPress={handleSplit}
            loading={splitLoading}
            disabled={
              busy || !splitAmountValid || validSplitDestinationId === null
            }
            fullWidth
          />
        </View>
      ) : (
        <ContainerPicker
          containers={containers}
          selectedId={item.storage_location_id}
          onSelect={onMoveTo}
          testIdPrefix="item-container"
        />
      )}
    </>
  );
};

export default ItemContainerSection;
