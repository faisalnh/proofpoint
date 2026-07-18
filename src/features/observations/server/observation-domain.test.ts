import assert from "node:assert/strict";
import test from "node:test";
import { canTransitionObservation, normalizeObservationStatus } from "./lifecycle";
import { getObservationPermissions } from "./permissions";
import {
  calculateObservationProgress,
  findIncompleteRequiredIndicators,
  isObservationAnswerComplete,
} from "./validation";
import type { ObservationIndicatorForProgress } from "../types";
import { parseObservationListQuery } from "../schemas";

const draft = { status: "draft" as const, staffId: "staff", managerId: "manager" };

test("draft responses are hidden from staff and directors", () => {
  assert.equal(
    getObservationPermissions({ id: "staff", roles: ["staff"] }, draft)
      .canViewResponses,
    false,
  );
  assert.equal(
    getObservationPermissions({ id: "director", roles: ["director"] }, draft)
      .canViewResponses,
    false,
  );
});

test("admin and assigned manager can view and edit draft responses", () => {
  for (const actor of [
    { id: "admin", roles: ["admin"] },
    { id: "manager", roles: ["manager"] },
  ]) {
    const permissions = getObservationPermissions(actor, draft);
    assert.equal(permissions.canViewResponses, true);
    assert.equal(permissions.canEdit, true);
    assert.equal(permissions.canSubmit, true);
  }
});

test("a manager who is the subject receives subject permissions", () => {
  const permissions = getObservationPermissions(
    { id: "staff", roles: ["manager", "staff"] },
    draft,
  );
  assert.equal(permissions.canViewRecord, true);
  assert.equal(permissions.canViewResponses, false);
  assert.equal(permissions.canEdit, false);
});

test("only canonical lifecycle transitions are allowed", () => {
  assert.equal(canTransitionObservation("draft", "submitted"), true);
  assert.equal(canTransitionObservation("submitted", "acknowledged"), true);
  assert.equal(canTransitionObservation("submitted", "draft"), true);
  assert.equal(canTransitionObservation("acknowledged", "draft"), true);
  assert.equal(canTransitionObservation("draft", "acknowledged"), false);
  assert.equal(normalizeObservationStatus("pending"), "draft");
  assert.equal(normalizeObservationStatus("reviewed"), "submitted");
  assert.equal(
    normalizeObservationStatus("reviewed", "2026-07-18T00:00:00Z"),
    "acknowledged",
  );
});

test("zero-value placeholder rows are incomplete", () => {
  assert.equal(isObservationAnswerComplete("SCALE", { score: 0 }), false);
  assert.equal(isObservationAnswerComplete("TEXT", { textValue: "  " }), false);
  assert.equal(
    isObservationAnswerComplete(
      "CHOICE",
      { selectedOption: "unknown" },
      ["yes", "no"],
    ),
    false,
  );
});

test("list query parsing falls back for invalid values", () => {
  const parsed = parseObservationListQuery(
    new URLSearchParams({
      status: "invalid",
      page: "0",
      pageSize: "999",
      sort: "unknown",
      overdue: "maybe",
    }),
  );

  assert.equal(parsed.status, undefined);
  assert.equal(parsed.page, 1);
  assert.equal(parsed.pageSize, 20);
  assert.equal(parsed.sort, "updated_desc");
  assert.equal(parsed.overdue, undefined);
});

test("progress and incomplete required indicators use answer semantics", () => {
  const indicators: ObservationIndicatorForProgress[] = [
    {
      id: "scale",
      name: "Scale",
      sectionId: "section",
      sectionName: "Section",
      questionType: "SCALE",
      isRequired: true,
      answer: { score: 0 },
    },
    {
      id: "text",
      name: "Text",
      sectionId: "section",
      sectionName: "Section",
      questionType: "TEXT",
      isRequired: true,
      answer: { textValue: "complete" },
    },
    {
      id: "choice",
      name: "Choice",
      sectionId: "section",
      sectionName: "Section",
      questionType: "CHOICE",
      isRequired: false,
      scoreOptions: ["yes", "no"],
      answer: { selectedOption: "yes" },
    },
  ];

  assert.deepEqual(calculateObservationProgress(indicators), {
    requiredAnswered: 1,
    requiredTotal: 2,
    optionalAnswered: 1,
    optionalTotal: 1,
    percentage: 50,
  });
  assert.deepEqual(findIncompleteRequiredIndicators(indicators), [
    {
      sectionId: "section",
      sectionName: "Section",
      indicatorId: "scale",
      indicatorName: "Scale",
    },
  ]);
});
