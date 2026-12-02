import ThemedText from "@/components/Basic/ThemedText";
import type { TextProps } from "react-native";

interface OverlineLabelProps extends TextProps {
  /** Uppercase micro-labels are bold by default; unselected sort headers are not. */
  bold?: boolean;
}

/** Small uppercase caption used for tile headers and inventory column labels. */
const OverlineLabel: React.FC<OverlineLabelProps> = ({
  bold = true,
  style,
  ...rest
}) => (
  <ThemedText
    variant="caption"
    numberOfLines={1}
    style={[
      {
        textTransform: "uppercase",
        letterSpacing: 0.5,
      },
      bold ? { fontWeight: "600" } : undefined,
      style,
    ]}
    {...rest}
  />
);

export default OverlineLabel;
