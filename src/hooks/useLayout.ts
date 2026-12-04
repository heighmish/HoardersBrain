import { useWindowDimensions } from "react-native";

export interface LayoutMetrics {
  fontScale: number;
  isCompactWidth: boolean;
  isLargeText: boolean;
  /** True when fields that share a row should stack vertically. */
  shouldStack: boolean;
}

export const useLayout = (): LayoutMetrics => {
  const { width, fontScale } = useWindowDimensions();
  return {
    fontScale,
    isCompactWidth: width < 380,
    isLargeText: fontScale >= 1.3,
    shouldStack: fontScale >= 1.3 || (width < 380 && fontScale > 1.15),
  };
};
