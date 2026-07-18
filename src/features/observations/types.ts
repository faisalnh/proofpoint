export const OBSERVATION_STATUSES = [
  "draft",
  "submitted",
  "acknowledged",
] as const;

export const LEGACY_OBSERVATION_STATUSES = ["pending", "reviewed"] as const;

export type ObservationStatus = (typeof OBSERVATION_STATUSES)[number];
export type LegacyObservationStatus =
  (typeof LEGACY_OBSERVATION_STATUSES)[number];
export type ObservationStatusInput =
  | ObservationStatus
  | LegacyObservationStatus;

export const OBSERVATION_QUESTION_TYPES = ["SCALE", "TEXT", "CHOICE"] as const;
export type ObservationQuestionType =
  (typeof OBSERVATION_QUESTION_TYPES)[number];

export interface ObservationActor {
  id: string;
  roles: readonly string[];
}

export interface ObservationAccessRecord {
  status: ObservationStatusInput;
  staffId: string;
  managerId: string | null;
}

export interface ObservationPermissions {
  canViewRecord: boolean;
  canViewResponses: boolean;
  canEdit: boolean;
  canSubmit: boolean;
  canAcknowledge: boolean;
  canReopen: boolean;
  canReassign: boolean;
}

export interface ObservationAnswerValue {
  score?: number | null;
  textValue?: string | null;
  selectedOption?: string | null;
}

export interface ObservationIndicatorForProgress {
  id: string;
  name: string;
  sectionId: string;
  sectionName: string;
  questionType: ObservationQuestionType;
  isRequired: boolean;
  scoreOptions?: readonly string[] | null;
  answer?: ObservationAnswerValue | null;
}

export interface ObservationProgress {
  requiredAnswered: number;
  requiredTotal: number;
  optionalAnswered: number;
  optionalTotal: number;
  percentage: number;
}

export interface IncompleteObservationIndicator {
  sectionId: string;
  sectionName: string;
  indicatorId: string;
  indicatorName: string;
}
