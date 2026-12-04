import { useWindowDimensions } from "react-native";

export interface LayoutMetrics {
  /** True when fields that share a row should stack vertically. */
  shouldStack: boolean;
}

export const useLayout = (): LayoutMetrics => {
  const { width, fontScale } = useWindowDimensions();
  return {
    shouldStack: fontScale >= 1.3 || (width < 380 && fontScale > 1.15),
  };
};
