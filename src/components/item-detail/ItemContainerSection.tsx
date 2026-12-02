import { BadgeChip } from "@/components/Basic/Badge";
import Button from "@/components/Basic/Button";
import { DisclosureBody } from "@/components/Basic/DisclosureSection";
import NumericInput from "@/components/Basic/NumericInput";
import ThemedText from "@/components/Basic/ThemedText";
import type { Item, Storage } from "@/db/schema";
import { useTheme } from "@/stores/ThemeContext";
import type { PositiveInt } from "@/utils/numbers";
import { parsePositiveInt, stepIntText } from "@/utils/numbers";
import { useEffect, useReducer } from "react";
import { View } from "react-native";

type ContainerActionState =
  | { mode: "all" }
  | { mode: "split"; amountText: string; destinationId: number | null };

type ContainerAction =
  | { type: "ENTER_ALL" }
  | { type: "ENTER_SPLIT" }
  | { type: "SET_AMOUNT"; text: string }
  | { type: "STEP_AMOUNT"; delta: number; maxSplit: number }
  | { type: "SET_DESTINATION"; destinationId: number }
  | { type: "CLEAR_DESTINATION"; destinationId: number }
  | { type: "SYNC_QUANTITY"; quantity: number };

const maxSplitFor = (quantity: number) => (quantity > 1 ? quantity - 1 : 1);

const createInitialContainerState = (): ContainerActionState => ({
  mode: "all",
});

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
    case "STEP_AMOUNT":
      return state.mode === "split"
        ? {
            ...state,
            amountText: stepIntText(state.amountText, action.delta, {
              min: 1,
              max: action.maxSplit,
            }),
          }
        : state;
    case "SET_DESTINATION":
      return state.mode === "split"
        ? { ...state, destinationId: action.destinationId }
        : state;
    case "CLEAR_DESTINATION":
      return state.mode === "split" &&
        state.destinationId === action.destinationId
        ? { ...state, destinationId: null }
        : state;
    case "SYNC_QUANTITY": {
      // Keep the field in range when the live stack shrinks under it.
      if (action.quantity <= 1) {
        return { mode: "all" };
      }
      if (state.mode !== "split") {
        return state;
      }
      const maxSplit = maxSplitFor(action.quantity);
      return Number.parseInt(state.amountText, 10) > maxSplit
        ? { ...state, amountText: String(maxSplit) }
        : state;
    }
    default:
      return state;
  }
};

interface ItemContainerSectionProps {
  item: Item;
  containers: Storage[];
  busy: boolean;
  splitLoading: boolean;
  onMoveTo: (destinationId: number) => void;
  onSplit: (
    amount: PositiveInt,
    destinationId: number,
    onSuccess: () => void,
  ) => void;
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
  const theme = useTheme();
  const [state, dispatch] = useReducer(
    containerReducer,
    undefined,
    createInitialContainerState,
  );

  useEffect(() => {
    dispatch({ type: "SYNC_QUANTITY", quantity: item.quantity });
  }, [item.quantity]);

  const chipRow = {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: theme.spacing.xs,
  } as const;

  const otherContainers = containers.filter(
    (container) => container.storage_location_id !== item.storage_location_id,
  );
  const splitAmountText = state.mode === "split" ? state.amountText : "1";
  const splitDestinationId =
    state.mode === "split" ? state.destinationId : null;
  const parsedSplitAmount = parsePositiveInt(splitAmountText);
  const splitAmountValid =
    parsedSplitAmount !== null && parsedSplitAmount <= item.quantity - 1;
  const splitMode =
    state.mode === "split" &&
    item.quantity > 1 &&
    otherContainers.length > 0;
  const validSplitDestinationId = otherContainers.some(
    (container) => container.storage_location_id === splitDestinationId,
  )
    ? splitDestinationId
    : null;

  const adjustSplitAmount = (delta: number) =>
    dispatch({ type: "STEP_AMOUNT", delta, maxSplit: item.quantity - 1 });

  const handleSplit = () => {
    if (
      !splitAmountValid ||
      parsedSplitAmount === null ||
      validSplitDestinationId === null
    ) {
      return;
    }
    onSplit(parsedSplitAmount, validSplitDestinationId, () =>
      dispatch({ type: "ENTER_ALL" }),
    );
  };

  const handleMoveTo = (destinationId: number) => {
    dispatch({ type: "CLEAR_DESTINATION", destinationId });
    onMoveTo(destinationId);
  };

  return (
    <DisclosureBody>
      {item.quantity > 1 && otherContainers.length > 0 ? (
        <View style={chipRow}>
          <BadgeChip
            label={`Move all (${item.quantity})`}
            onPress={() => dispatch({ type: "ENTER_ALL" })}
            selected={state.mode === "all"}
            testID="move-mode-all"
          />
          <BadgeChip
            label="Split stack"
            onPress={() => dispatch({ type: "ENTER_SPLIT" })}
            selected={state.mode === "split"}
            testID="move-mode-split"
          />
        </View>
      ) : null}
      {splitMode ? (
        <View style={{ gap: theme.spacing.sm }}>
          <NumericInput
            keyboardType="number-pad"
            value={splitAmountText}
            testID="split-amount-input"
            onChangeText={(text) => dispatch({ type: "SET_AMOUNT", text })}
            buttonDecrement={() => adjustSplitAmount(-1)}
            buttonIncrement={() => adjustSplitAmount(1)}
          />
          <ThemedText variant="caption">
            {`Choose 1 to ${item.quantity - 1}`}
          </ThemedText>
          <View style={chipRow}>
            {otherContainers.map((container) => {
              const selected =
                splitDestinationId === container.storage_location_id;
              return (
                <BadgeChip
                  key={`split-destination-${container.storage_location_id}`}
                  label={container.name}
                  onPress={() =>
                    dispatch({
                      type: "SET_DESTINATION",
                      destinationId: container.storage_location_id,
                    })
                  }
                  selected={selected}
                  testID={`split-destination-${container.storage_location_id}`}
                />
              );
            })}
          </View>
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
        <View style={chipRow}>
          {containers.map((container) => {
            const selected =
              container.storage_location_id === item.storage_location_id;
            return (
              <BadgeChip
                key={`item-container-${container.storage_location_id}`}
                label={container.name}
                onPress={() => handleMoveTo(container.storage_location_id)}
                selected={selected}
                testID={`item-container-${container.storage_location_id}`}
              />
            );
          })}
        </View>
      )}
    </DisclosureBody>
  );
};

export default ItemContainerSection;
