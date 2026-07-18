import type {
  ObservationActivityEntry,
  ObservationDetail,
  ObservationPermissions,
  ObservationStatus,
} from "./types";

export type ObservationPrimaryAction = "submit" | "acknowledge" | "reopen" | null;

export function getObservationPrimaryAction(
  permissions: ObservationPermissions,
): ObservationPrimaryAction {
  if (permissions.canAcknowledge) return "acknowledge";
  if (permissions.canSubmit) return "submit";
  if (permissions.canReopen) return "reopen";
  return null;
}

export function shouldShowObservationResponses(
  permissions: ObservationPermissions,
): boolean {
  return permissions.canViewResponses;
}

export function sortObservationActivity(
  activity: readonly ObservationActivityEntry[],
): ObservationActivityEntry[] {
  return [...activity].sort(
    (left, right) =>
      new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime(),
  );
}

export function getObservationStageTimestamp(
  observation: Pick<
    ObservationDetail,
    "status" | "createdAt" | "reopenedAt" | "submittedAt" | "acknowledgedAt"
  >,
  stage: ObservationStatus,
): string | null {
  if (stage === "draft") return observation.reopenedAt ?? observation.createdAt;
  if (stage === "submitted") return observation.submittedAt;
  return observation.acknowledgedAt;
}

export function getObservationAgeStart(
  observation: Pick<
    ObservationDetail,
    "status" | "createdAt" | "reopenedAt" | "submittedAt" | "acknowledgedAt"
  >,
): string {
  return (
    getObservationStageTimestamp(observation, observation.status) ??
    observation.createdAt
  );
}
