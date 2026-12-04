import ThemedText from "@/components/Basic/ThemedText";
import type { TextProps } from "react-native";
import { StyleSheet } from "react-native";

interface OverlineLabelProps extends TextProps {
  /** Uppercase micro-labels are bold by default; unselected sort headers are not. */
  bold?: boolean;
  /** Marks the label as a section heading for screen readers. */
  asHeader?: boolean;
}

/** Small uppercase caption used for tile headers and inventory column labels. */
const OverlineLabel: React.FC<OverlineLabelProps> = ({
  bold = true,
  asHeader = false,
  style,
  accessibilityRole,
  ...rest
}) => (
  <ThemedText
    variant="caption"
    accessibilityRole={asHeader ? "header" : accessibilityRole}
    style={[styles.overline, bold ? styles.bold : undefined, style]}
    {...rest}
  />
);

const styles = StyleSheet.create({
  overline: {
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  bold: {
    fontWeight: "600",
  },
});

export default OverlineLabel;
