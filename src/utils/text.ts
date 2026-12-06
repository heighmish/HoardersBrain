/** Trims a user-entered string, returning null when absent or blank. */
export const trimmedOrNull = (
  value: string | null | undefined,
): string | null => {
  if (value == null) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

/** Lower-cased, dash-joined label for use inside a testID. */
export const testIDSlug = (value: string): string =>
  value.toLowerCase().replace(/\s+/g, "-");

/** "1 item" / "2 items" style count label. */
export const formatCount = (
  count: number,
  singular: string,
  plural?: string,
): string => `${count} ${count === 1 ? singular : (plural ?? `${singular}s`)}`;
