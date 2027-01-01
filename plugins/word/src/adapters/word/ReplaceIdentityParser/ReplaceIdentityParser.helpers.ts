import type { ReplaceSuggestionIdentity } from "@stylistic/ui";

/**
 * Checks that an identity carries a non-empty group id and a group position
 * that fits inside the group size.
 *
 * @param identity - The persisted identity to inspect.
 * @returns True when the group id, index and size are consistent.
 */
export function hasValidGroup(identity: ReplaceSuggestionIdentity): boolean {
  return (
    identity.groupId.trim().length > 0 &&
    Number.isInteger(identity.groupIndex) &&
    identity.groupIndex >= 0 &&
    Number.isInteger(identity.groupSize) &&
    identity.groupSize >= 1 &&
    identity.groupIndex < identity.groupSize
  );
}
