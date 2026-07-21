# Observation Workspace Revamp — Detailed Implementation Plan

Status: Proposed v1
Owner: MAD Labs
Last updated: 2026-07-18
Scope: Observation runtime UI, navigation, APIs, permissions, progress tracking, and supporting data model

---

## 1. Purpose

Refactor Observation from a single, overloaded page into a role-aware workspace where users can quickly:

- Understand the current observation pipeline.
- Find records requiring their action.
- Search, filter, sort, and revisit observations.
- Create observations through a guided flow.
- Complete long observation forms safely.
- Review a clear report and process timeline.
- Monitor team and organisation progress without entering individual forms.

The current implementation in `src/app/observations/page.tsx` combines dashboard, list, creation, editing, reporting, acknowledgement, and audit history in one client component. This plan separates those responsibilities while preserving the existing manager-created and staff-acknowledged workflow.

---

## 2. Resolved Product Decisions

These decisions use the recommended settings from the assessment and are treated as implementation requirements.

| # | Decision |
|---|---|
| 1 | **Draft answer content is private.** Staff may not view scores, notes, responses, or evidence until the manager submits the observation. |
| 2 | **All required indicators must be completed before submission.** Partial drafts remain allowed, but submission is blocked until every required indicator has a valid answer. |
| 3 | **Canonical lifecycle is Draft → Awaiting Acknowledgement → Completed.** Database values remain `draft`, `submitted`, and `acknowledged` in the first release to minimize migration risk. UI labels use user-friendly lifecycle names. |
| 4 | Existing `pending` and `reviewed` values are deprecated. They are not shown as active workflow options. Existing records are migrated according to the rules in Section 11. |
| 5 | **Acknowledgement means “I have reviewed this observation.”** Staff cannot edit the manager’s answers. A staff response or dispute workflow is out of scope for this release. |
| 6 | **Observation date and due date are added.** Observation date records when the observation occurred or is scheduled. Due date controls aging and overdue indicators. |
| 7 | **Admins may reopen a submitted or completed observation.** Managers cannot reopen directly; they contact an admin. Reopening returns the record to `draft`, preserves the audit history, clears submission/acknowledgement timestamps, and notifies affected users. |
| 8 | **Managers can only observe active staff in their own department.** Admin keeps organisation-wide assignment capability. Existing backend rules remain authoritative. |
| 9 | **Directors are organisation-wide read-only monitors.** They can view submitted/completed results and aggregate progress, but not draft answer content. |
| 10 | **Creation notification is sent to the assigned manager, not the observed staff.** Staff is notified only after submission, when the result is ready to review. |
| 11 | **Autosave remains the default editor behavior.** The editor must display reliable `Unsaved`, `Saving`, `Saved`, and `Save failed` states. |
| 12 | **One observation gets one stable URL.** List selection must navigate to `/observations/[observationId]`; selected records are no longer stored only in page state. |
| 13 | **No scoring aggregate is introduced in this release.** Progress measures form completion, not performance. Existing per-indicator scores remain visible in reports. |
| 14 | **Evidence upload is out of scope for the first implementation slice.** Existing `ObservationAnswer.evidence` remains supported in the data model but is not required for the revamp. |
| 15 | **Observation templates remain managed through Rubrics.** `/observation-forms` continues to redirect to `/rubrics?tab=observation-form`. |

---

## 3. Goals and Success Criteria

### 3.1 Product goals

1. Reduce the time required to find an observation needing action.
2. Make every observation’s current stage and next action obvious.
3. Make long forms safe and efficient to complete.
4. Support growing observation volume without loading every answer into the list.
5. Give administrators and directors useful progress visibility.
6. Make routes bookmarkable, shareable, and compatible with notifications.
7. Separate role-specific tasks without duplicating core components.

### 3.2 Measurable success criteria

The release is successful when:

- A user can reach any observation from a stable URL.
- A manager can reach a draft requiring work within two interactions from `/observations`.
- A staff user can identify and acknowledge a submitted observation within two interactions.
- The list supports server-side search, filters, sorting, and pagination.
- The list endpoint does not return full observation answers.
- All required questions are enforced consistently by UI and API.
- Draft content cannot be retrieved by staff or directors through the detail API.
- Every lifecycle mutation creates an activity record.
- Desktop, tablet, and mobile layouts do not rely on the current fixed five-column grid.
- Failed answer saves are visibly distinguishable from successful saves.

---

## 4. Non-Goals

The following are explicitly excluded from this release:

- Staff comments, disputes, or threaded discussion.
- Multi-reviewer approval chains.
- Supervisor-specific observation workflow.
- Offline form completion.
- Bulk observation creation.
- Calendar integration.
- PDF export redesign.
- Automatic performance scoring or grade calculation.
- Evidence upload UI.
- Configurable lifecycle states.
- Deleting observations from the normal UI.

These may be added later without changing the core route and component architecture defined here.

---

## 5. Personas and Permissions

Authorization must be enforced in API routes. UI visibility is supplemental and must never be the only permission control.

### 5.1 Permission matrix

| Action | Staff subject | Other staff | Assigned manager | Other manager | Director | Admin |
|---|---:|---:|---:|---:|---:|---:|
| See own draft record shell | ✅ | ❌ | N/A | ❌ | ✅ aggregate only | ✅ |
| See draft answer content | ❌ | ❌ | ✅ | ❌ | ❌ | ✅ |
| See submitted answer content | ✅ | ❌ | ✅ | ❌ | ✅ | ✅ |
| See completed answer content | ✅ | ❌ | ✅ | ❌ | ✅ | ✅ |
| Create observation | ❌ | ❌ | ✅ own department | ❌ | ❌ | ✅ |
| Edit draft answers | ❌ | ❌ | ✅ assigned only | ❌ | ❌ | ✅ |
| Submit draft | ❌ | ❌ | ✅ assigned only | ❌ | ❌ | ✅ |
| Acknowledge submitted | ✅ subject only | ❌ | ❌ | ❌ | ❌ | ❌ |
| Reassign manager | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| Reopen observation | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| View organisation dashboard | own only | own only | own workload/dept | own workload/dept | ✅ | ✅ |
| View activity | ✅ own record | ❌ | ✅ assigned | ❌ | ✅ | ✅ |

### 5.2 Draft visibility behavior

Staff and directors may see that a draft exists when it is relevant to their list or aggregate counts, but they must not receive:

- Answers
- Scores
- Notes
- Selected options
- Text responses
- Evidence
- Per-question completion details that reveal response patterns

Staff-facing draft copy:

> Observation in progress. Results will be available after your manager submits the observation.

Director dashboards may include total draft counts and age, but the director detail API must not expose draft answer content.

### 5.3 Role precedence

Users may hold multiple roles. Apply the most privileged applicable permission for the requested action:

1. Admin override
2. Assigned manager permissions
3. Director read-only permissions
4. Subject staff permissions

A manager who is also the subject of another observation receives staff permissions for that record unless they are admin.

---

## 6. Canonical Lifecycle

### 6.1 User-facing stages

```mermaid
stateDiagram-v2
    [*] --> Draft: Observation created
    Draft --> AwaitingAcknowledgement: Manager submits
    AwaitingAcknowledgement --> Completed: Staff acknowledges
    AwaitingAcknowledgement --> Draft: Admin reopens
    Completed --> Draft: Admin reopens
```

### 6.2 Database mapping

| UI stage | Database status | Meaning |
|---|---|---|
| Draft | `draft` | Assigned manager is completing the form. |
| Awaiting acknowledgement | `submitted` | Form is locked and visible to staff. |
| Completed | `acknowledged` | Staff confirmed they reviewed the result. |

### 6.3 Deprecated database values

- `pending`
- `reviewed`

The Prisma enum may retain these values temporarily for compatibility during migration. New application code must not create them.

### 6.4 Allowed transitions

Create a centralized server helper, for example:

`src/features/observations/server/lifecycle.ts`

```ts
export const observationTransitions = {
  draft: ["submitted"],
  submitted: ["acknowledged", "draft"],
  acknowledged: ["draft"],
} as const;
```

Every transition must:

1. Verify actor permission.
2. Verify current status.
3. Perform validation.
4. Update timestamps atomically.
5. Insert `ObservationUpdate`.
6. Send notifications after the transaction succeeds.
7. Return the normalized observation summary.

### 6.5 Timestamp rules

| Transition | Timestamp behavior |
|---|---|
| Create draft | Set `createdAt`, `updatedAt`; leave submission and acknowledgement null. |
| Submit | Set `submittedAt = now`, `acknowledgedAt = null`. |
| Acknowledge | Set `acknowledgedAt = now`. |
| Reopen | Set `submittedAt = null`, `acknowledgedAt = null`, update `updatedAt`. Preserve activity rows. |

---

## 7. Information Architecture and Routes

### 7.1 Target routes

```text
/observations
    Role-aware overview and action-required dashboard

/observations/all
    Searchable and filterable observation list

/observations/new
    Guided observation creation

/observations/[observationId]
    Stable observation summary/report route

/observations/[observationId]/edit
    Focused manager/admin draft editor
```

### 7.2 Route responsibilities

#### `/observations`

- Summary cards
- Pipeline counts
- Needs-attention queue
- Recent observations
- Role-specific primary actions
- No full observation form

#### `/observations/all`

- Full list
- Search and filters
- Sorting
- Pagination
- Shareable query parameters
- Responsive table/cards

#### `/observations/new`

- Manager/admin only
- Guided creation wizard
- Redirect to the new draft editor after success

#### `/observations/[observationId]`

- Summary and report
- Responses
- Activity
- Role-aware primary next action
- Draft shell for staff without answer content

#### `/observations/[observationId]/edit`

- Assigned manager/admin only
- Draft status only
- Section navigation
- Autosaved response inputs
- Validation and submit flow

### 7.3 Query parameter contract for `/observations/all`

```text
q=<search text>
status=draft|submitted|acknowledged
staffId=<uuid>
managerId=<uuid>|me
departmentId=<uuid>
rubricId=<uuid>
actionRequired=true|false
overdue=true|false
from=YYYY-MM-DD
to=YYYY-MM-DD
sort=updated_desc|updated_asc|created_desc|created_asc|due_asc|due_desc
page=<positive integer>
pageSize=10|20|50
```

Invalid values fall back to defaults and do not produce server errors.

### 7.4 Default list views by role

| Role | Default view |
|---|---|
| Staff | `actionRequired=true`, then most recently submitted/completed |
| Manager | `managerId=me&actionRequired=true` |
| Director | all visible records, `sort=updated_desc` |
| Admin | all records, `sort=updated_desc` |

### 7.5 Header navigation changes

Update `src/components/layout/Header.tsx`:

- Active state must use prefix matching for nested Observation routes.
- Example: `pathname === path || pathname.startsWith(`${path}/`)`.
- Add mobile navigation using the existing `Sheet` component.
- Observation remains one top-level item; internal navigation is handled inside the workspace.

---

## 8. Page-Level UX Specification

## 8.1 Observation Overview

### Layout

1. Header
2. Role-aware summary cards
3. Pipeline/status distribution
4. Needs-attention queue
5. Recent observations
6. Optional team/organisation progress for privileged roles

### Header content

- Title: `Observations`
- Subtitle varies by role.
- Primary action:
  - Manager/admin: `New observation`
  - Staff with pending item: `Review pending observation`
  - Director: no create action
- Secondary action: `View all`

### Summary cards

#### Manager

- Drafts in progress
- Awaiting acknowledgement
- Completed this month
- Overdue/stale

#### Staff

- Needs acknowledgement
- In progress
- Completed
- Latest result date

#### Director/admin

- Total active
- Awaiting acknowledgement
- Completed this month
- Overdue/stale

Each count card links to `/observations/all` with the corresponding filters.

### Needs-attention rules

An item needs action when:

- Assigned manager + status `draft`.
- Subject staff + status `submitted`.
- Admin + observation is overdue or has no assigned manager.

Director has no transactional action queue; show `Requires follow-up` based on overdue records.

### Aging rules

- `overdue`: `dueAt < now` and status is not `acknowledged`.
- `stale draft`: status `draft`, not overdue, and `updatedAt` is older than 7 days.
- `awaiting acknowledgement`: status `submitted`.
- `stale acknowledgement`: status `submitted` for more than 7 days.

Thresholds should be constants in one server/client shared configuration module.

### Empty states

- Manager with no records: encourage creating an observation.
- Staff with no records: explain that manager-created observations will appear here.
- Director/admin with no records: show setup guidance and a link to Observation Forms/Rubrics.

---

## 8.2 Observation List

### Desktop table columns

| Column | Content |
|---|---|
| Staff | Name and department |
| Observation | Form name; optional title |
| Manager | Assigned manager |
| Status | User-facing status badge |
| Progress | Answered required / total required for drafts; complete for submitted/completed |
| Observation date | `observationDate`, or `Not scheduled` |
| Due | Date plus overdue indicator |
| Updated | Relative date with exact date in tooltip |
| Action | Role-aware button/menu |

### Mobile card content

- Staff name
- Form/title
- Status badge
- Manager
- Progress or stage
- Due date
- Primary next action
- Overflow menu

### Filter bar

Desktop:

- Search field
- Status select
- Department select when allowed
- Manager select for director/admin
- Form select
- Date range popover
- `Needs action` toggle
- `Overdue` toggle
- Sort menu
- Clear filters

Mobile:

- Search field
- `Filters` button opening a Sheet
- Active filter chips

### Row actions

| Context | Primary action |
|---|---|
| Assigned manager, draft | Continue |
| Staff, submitted | Review & acknowledge |
| Any allowed reader | View |
| Admin, submitted/completed | Reopen in overflow menu |
| Admin | Reassign manager in overflow menu |

### Pagination

- Default page size: 20
- Options: 10, 20, 50
- Preserve filters when changing page
- Reset page to 1 when filters change
- Display range: `21–40 of 126`

### Loading and failure states

- Use table/card skeletons.
- Show an inline error panel with Retry.
- Do not convert failed requests into an empty-state message.

---

## 8.3 New Observation Wizard

### Access

- Manager and admin only.
- Manager staff options are department-scoped.
- Admin may select any active staff and eligible manager.

### Step 1: Select staff

Fields/display:

- Searchable staff combobox
- Full name
- Email
- Department
- Roles

Rules:

- Manager cannot select self.
- Only active users with staff role.
- Staff selection determines eligible forms.
- Changing staff clears selected form.

### Step 2: Select form

Display each eligible form with:

- Form name
- Description
- Workflow name
- Section count
- Indicator count

Rules:

- Only active role-workflow assignments.
- Only `CLASSROOM_OBSERVATION` or `GENERIC` templates.
- Show an actionable empty state when no form is assigned:
  - Admin link: `/rubrics?tab=observation-form`
  - Manager guidance: contact administrator

### Step 3: Details and assignment

Fields:

- Title, optional; defaults to `{Form name} — {Staff name}`
- Description/purpose, optional
- Observation date, optional initially but recommended
- Due date, required
- Assigned manager
  - Manager: fixed to current user
  - Admin: searchable manager selection, defaults to current admin

Validation:

- `dueAt` cannot precede `observationDate` when both are present.
- Due date cannot be in the past for new observations.
- Selected manager must be active.

### Step 4: Review and create

Summarize:

- Staff
- Department
- Form
- Manager
- Observation date
- Due date
- Notification recipients

Actions:

- Back
- Create draft

On success:

- Create activity entry.
- Notify assigned manager if creator and manager are different.
- Do not notify staff.
- Redirect to `/observations/[id]/edit`.

### Wizard behavior

- Keep state while moving between steps.
- Warn before leaving after meaningful input.
- Do not persist a server record until final confirmation.

---

## 8.4 Observation Detail

### Header

- Breadcrumb: `Observations / {staff name} / {form name}`
- Title
- Status badge
- Staff, manager, department
- Observation and due dates
- Created/submitted/acknowledged dates as applicable
- Role-aware primary action

### Status stepper

Stages:

1. Created
2. Form completed/submitted
3. Staff acknowledged

Each completed stage displays actor and timestamp from activity/status data.

### Tabs

Use query parameter or nested local tab state:

```text
?tab=summary
?tab=responses
?tab=activity
```

Default: `summary`.

#### Summary tab

- Current stage and next action
- Form completion summary
- Section-level completion
- Key dates
- Staff/manager metadata
- Overdue/stale warning
- Staff-facing explanation of acknowledgement

For submitted/completed records, section summary may show response counts. Do not introduce weighted performance aggregates.

#### Responses tab

- Read-only section and indicator responses
- Section anchor navigation for long forms
- Question type labels only where helpful
- Empty answers clearly marked
- Scores formatted consistently
- Notes visually separated from scores

Draft behavior:

- Assigned manager/admin: can see responses and receives `Continue editing` action.
- Staff/director: response content is not included in the API response; show the private draft message.

#### Activity tab

Display chronological events:

- Created
- Submitted
- Acknowledged
- Reopened
- Manager reassigned
- Reminder sent, if implemented later

Each event includes:

- Actor
- Action
- Timestamp
- Optional notes

Use the label `Activity`, not `Audit Trail`, in the general UI.

### Action confirmations

#### Submit

Dialog content:

- Confirm responses become locked.
- Confirm staff will be notified.
- Show required completion count.
- Block confirm if validation fails.

#### Acknowledge

Dialog content:

- “I confirm that I have reviewed this observation.”
- Explain that acknowledgement does not mean agreement.
- Explain that it cannot be undone by staff.

#### Reopen

Admin-only dialog:

- Require a reason with minimum 10 characters.
- Explain that staff acknowledgement is cleared.
- Notify manager and staff.

---

## 8.5 Focused Observation Editor

### Desktop layout

Use a three-region layout at large breakpoints:

1. Section navigator
2. Main form
3. Progress/action sidebar

At medium and small breakpoints, collapse to one main column with section navigation in a Sheet or select.

### Section navigator

For each section show:

- Section name
- Completed required count / total required
- Completion icon
- Error icon if a save failed in the section

Actions:

- Jump to section
- Jump to first incomplete required indicator

### Main form

Each indicator card contains:

- Indicator name
- Description
- Required marker
- Evidence guidance when available
- Input control
- Per-item save state

Supported types:

- `SCALE`
- `TEXT`
- `CHOICE`

### Validation rules

#### SCALE

- Required when indicator is required.
- Integer from 1 to 100.
- Reject decimal, zero, negative, and values over 100 in API and UI.
- Notes remain optional unless a future template rule says otherwise.

#### TEXT

- Trim whitespace.
- Required responses must contain non-whitespace content.

#### CHOICE

- Selected value must match one configured option when options exist.
- Free-text fallback remains supported only for legacy indicators with no configured options.

### Autosave state machine

```mermaid
stateDiagram-v2
    Saved --> Unsaved: Input changes
    Unsaved --> Saving: Debounce or blur
    Saving --> Saved: Request succeeds
    Saving --> SaveFailed: Request fails
    SaveFailed --> Saving: Retry
    Saved --> Unsaved: Input changes again
```

Implementation requirements:

- Debounce text and note saves by approximately 700 ms.
- Save choice immediately.
- Save score after valid input blur or debounce.
- Abort or supersede stale requests for the same indicator.
- Never show `Saved` if the API returned an error.
- Keep failed local input visible.
- Provide Retry at item and page level.
- Display `All changes saved` and last successful save time in the sidebar/sticky bar.

### Navigation protection

Prompt before route change or browser unload when:

- Any indicator is unsaved.
- A save request is in progress.
- A save has failed.

### Submission review

`Review & submit` opens a validation summary:

- Required completed / required total
- List of incomplete required indicators grouped by section
- Count of optional unanswered indicators
- Save failures

Clicking an incomplete item closes the dialog and scrolls to that indicator.

### Sticky actions

- Desktop: right sidebar and bottom fallback.
- Mobile: sticky bottom bar.
- Actions:
  - Back to summary
  - Save retry when needed
  - Review & submit

---

## 9. Data Model Changes

## 9.1 Observation additions

Add to `Observation`:

```prisma
model Observation {
  // existing fields
  observationDate DateTime? @map("observation_date")
  dueAt           DateTime? @map("due_at")
  reopenedAt      DateTime? @map("reopened_at")

  @@index([dueAt])
  @@index([observationDate])
}
```

Notes:

- Keep `dueAt` nullable at the database level for legacy records.
- Require it in the new creation API/UI.
- Existing records without a due date display `No due date` and are excluded from overdue calculations.

## 9.2 Indicator required flag

Add to `RubricIndicator`:

```prisma
isRequired Boolean @default(true) @map("is_required")
```

Migration default is `true`, matching the recommended submission rule. If existing production forms intentionally allow optional questions, administrators must update those indicators after deployment.

The Rubric editor must expose a `Required` toggle for observation indicators. If modifying the Rubric editor would delay the Observation release, ship with all existing indicators required and add the toggle in the same release before administrators create optional questions.

## 9.3 Activity model usage

Continue using `ObservationUpdate` in the first release, but standardize `statusTo` values for non-status events:

- `created`
- `submitted`
- `acknowledged`
- `reopened`
- `manager_reassigned`

Recommended near-term improvement:

```prisma
enum ObservationEventType {
  created
  submitted
  acknowledged
  reopened
  manager_reassigned
}
```

Then add `eventType` to `ObservationUpdate`. This is preferable to overloading `statusTo`, but can be a follow-up migration if minimizing schema changes is necessary.

For this plan, implement `eventType` now to keep Activity semantically correct:

```prisma
model ObservationUpdate {
  // existing fields
  eventType String @default("status_changed") @map("event_type") @db.Text
}
```

Use string rather than enum initially to avoid another rigid lifecycle enum.

## 9.4 Optional future fields not included

- Academic term
- Location/classroom
- Duration
- Staff response
- Cancellation status
- Soft delete/archive

---

## 10. API Design

All API responses use camelCase. Raw database snake_case fields must be normalized in server mapping functions, not in React components.

Create shared schemas and DTOs under:

```text
src/features/observations/
├── schemas.ts
├── types.ts
└── server/
    ├── permissions.ts
    ├── lifecycle.ts
    ├── queries.ts
    ├── mappers.ts
    └── validation.ts
```

Use Zod for query, body, and response-adjacent validation.

## 10.1 `GET /api/observations`

### Purpose

Paginated list and filter endpoint. It must not return full answers.

### Request

Uses the query parameters from Section 7.3.

### Response

```ts
interface ObservationListResponse {
  data: ObservationListItem[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
  summary: {
    draft: number;
    awaitingAcknowledgement: number;
    completed: number;
    actionRequired: number;
    overdue: number;
  };
}

interface ObservationListItem {
  id: string;
  title: string | null;
  status: "draft" | "submitted" | "acknowledged";
  staff: PersonSummary;
  manager: PersonSummary | null;
  department: { id: string; name: string } | null;
  rubric: { id: string; name: string };
  createdAt: string;
  updatedAt: string;
  observationDate: string | null;
  dueAt: string | null;
  submittedAt: string | null;
  acknowledgedAt: string | null;
  progress: {
    requiredAnswered: number;
    requiredTotal: number;
    optionalAnswered: number;
    optionalTotal: number;
    percentage: number;
  } | null;
  isOverdue: boolean;
  isStale: boolean;
  nextAction: "continue" | "acknowledge" | "view" | "follow_up";
}
```

### Permission filtering

- Admin/director: organisation-wide shell records.
- Manager: records assigned to current user.
- Staff: records where current user is subject.
- Draft progress for staff/director should be `null` or limited to a neutral percentage if product later approves it. This release returns `null` to avoid leaking answer progress.

### Query implementation

- Use SQL count/window or separate count query.
- Aggregate answer counts in SQL.
- Avoid one query per observation.
- Add indexes used by filters.
- Escape search through parameterized queries.

## 10.2 `GET /api/observations/summary`

### Purpose

Overview cards and needs-attention preview without loading the full list.

### Response

```ts
interface ObservationSummaryResponse {
  counts: {
    draft: number;
    awaitingAcknowledgement: number;
    completed: number;
    actionRequired: number;
    overdue: number;
    stale: number;
    completedThisMonth: number;
  };
  needsAttention: ObservationListItem[];
  recent: ObservationListItem[];
  pipeline: Array<{
    status: "draft" | "submitted" | "acknowledged";
    count: number;
  }>;
}
```

Return at most five `needsAttention` and five `recent` items.

## 10.3 `POST /api/observations`

### Request

```ts
interface CreateObservationRequest {
  staffId: string;
  rubricId: string;
  workflowId?: string;
  managerId?: string;
  title?: string;
  description?: string;
  observationDate?: string;
  dueAt: string;
}
```

### Validation

- Manager/admin permission.
- Staff active and has staff role.
- Manager cannot observe self unless admin explicitly assigns another manager.
- Department restrictions.
- Form assignment restrictions.
- Manager exists and has allowed manager/admin role.
- Due date is valid and not before observation date.
- Title trimmed and length limited.
- Create answer rows only if needed for legacy compatibility. Prefer lazy upsert to avoid zero-value rows being mistaken for answers.

### Notification

- Notify assigned manager only when creator differs from manager.
- Do not notify staff.

### Response

Return a normalized detail summary with `201`.

## 10.4 `GET /api/observations/[id]`

### Response shape

```ts
interface ObservationDetailResponse {
  observation: ObservationDetail;
  permissions: {
    canViewResponses: boolean;
    canEdit: boolean;
    canSubmit: boolean;
    canAcknowledge: boolean;
    canReopen: boolean;
    canReassign: boolean;
  };
}
```

### Security rule

Do not query or serialize answers when `canViewResponses` is false. Hiding them only in the component is insufficient.

### Detail content

- Metadata
- Rubric sections and indicators
- Answers when permitted
- Activity
- Progress
- Permission flags

Permission flags should be server-derived so UI behavior does not duplicate authorization logic.

## 10.5 `PATCH /api/observations/[id]`

Admin metadata/reassignment endpoint.

Supported fields:

```ts
{
  managerId?: string;
  title?: string;
  description?: string;
  observationDate?: string | null;
  dueAt?: string | null;
}
```

Rules:

- Manager may update title, description, observation date, and due date while draft.
- Only admin may reassign manager.
- Reassignment creates an activity entry and notifies old/new managers as applicable.

## 10.6 `PUT /api/observations/[id]/answers/[indicatorId]`

Replace the generic `/api/observations/answer` endpoint for new UI usage.

### Request

Discriminated by indicator type:

```ts
{ type: "SCALE"; score: number; note?: string }
{ type: "TEXT"; textValue: string }
{ type: "CHOICE"; selectedOption: string }
```

### Rules

- Assigned manager/admin only.
- Draft only.
- Indicator must belong to observation rubric.
- Validate value against indicator type and options.
- Return normalized answer plus server save timestamp.

### Response

```ts
{
  answer: ObservationAnswerDto;
  savedAt: string;
  progress: ObservationProgress;
}
```

Keep the old endpoint temporarily if other clients use it, then remove after the page migration.

## 10.7 `PATCH /api/observations/[id]/submit`

### Validation

- Assigned manager/admin.
- Current status `draft`.
- No incomplete required indicators.
- No invalid saved values.

### Error response

Use `422` with structured details:

```ts
{
  error: "Observation is incomplete.";
  code: "INCOMPLETE_REQUIRED_INDICATORS";
  incomplete: Array<{
    sectionId: string;
    sectionName: string;
    indicatorId: string;
    indicatorName: string;
  }>;
}
```

### Success

- Transactionally update status/timestamps and insert activity.
- Notify staff.
- Return normalized status and permissions.

## 10.8 `PATCH /api/observations/[id]/acknowledge`

### Request

```ts
{ confirmed: true }
```

### Rules

- Subject staff only.
- Current status `submitted`.
- Idempotency: if already acknowledged by the same subject, return current state rather than producing duplicate activity.

### Success

- Update status/timestamp and activity transactionally.
- Notify assigned manager and admins according to notification preferences.

## 10.9 `PATCH /api/observations/[id]/reopen`

### Request

```ts
{ reason: string }
```

### Rules

- Admin only.
- Current status `submitted` or `acknowledged`.
- Reason minimum 10 characters.

### Success

- Status becomes `draft`.
- Clear submission/acknowledgement timestamps.
- Record prior status and reason in activity.
- Notify manager and staff.

---

## 11. Database Migration and Backward Compatibility

## 11.1 Migration steps

Create a new Prisma migration after the latest existing migration.

1. Add `observation_date`, `due_at`, and `reopened_at` to `observations`.
2. Add `is_required BOOLEAN NOT NULL DEFAULT true` to `rubric_indicators`.
3. Add `event_type TEXT NOT NULL DEFAULT 'status_changed'` to `observation_updates`.
4. Add indexes:
   - `observations(due_at)`
   - `observations(observation_date)`
   - Composite indexes considered after query review:
     - `observations(status, due_at)`
     - `observations("managerId", status, updated_at)`
     - `observations("staffId", status, updated_at)`
5. Backfill activity event types based on `status_to`.
6. Migrate deprecated statuses.

## 11.2 Deprecated status migration

Recommended mapping:

| Existing value | New value | Rationale |
|---|---|---|
| `pending` | `draft` | No implemented pending-stage behavior exists; safest editable state. |
| `reviewed` with `acknowledged_at` | `acknowledged` | Record is effectively complete. |
| `reviewed` without `acknowledged_at` | `submitted` | Treat as ready for staff acknowledgement. |

Before applying migration in production, run a read-only count query and review affected records.

## 11.3 Due date backfill

Do not invent due dates for legacy records.

- Existing `dueAt` remains null.
- New creation requires due date.
- Legacy records show `No due date`.
- Admin may add a due date from detail metadata editing.

## 11.4 Existing zero-value answer rows

The current creation flow precreates answers with score `0`. Progress logic must treat an answer as completed only when:

- SCALE: score is between 1 and 100.
- TEXT: trimmed text is non-empty.
- CHOICE: selected option is non-empty and valid.

Do not count row existence as completion.

---

## 12. Frontend Architecture

## 12.1 Feature directory

```text
src/features/observations/
├── api/
│   ├── queryKeys.ts
│   ├── queries.ts
│   └── mutations.ts
├── components/
│   ├── ObservationActionMenu.tsx
│   ├── ObservationActivity.tsx
│   ├── ObservationCard.tsx
│   ├── ObservationCreateWizard.tsx
│   ├── ObservationFilters.tsx
│   ├── ObservationFormEditor.tsx
│   ├── ObservationList.tsx
│   ├── ObservationPipeline.tsx
│   ├── ObservationProgress.tsx
│   ├── ObservationResponseView.tsx
│   ├── ObservationSectionNav.tsx
│   ├── ObservationStatusBadge.tsx
│   ├── ObservationStatusStepper.tsx
│   └── ObservationSummaryCards.tsx
├── hooks/
│   ├── useObservationFilters.ts
│   ├── useObservationPermissions.ts
│   └── useObservationSaveState.ts
├── server/
│   ├── lifecycle.ts
│   ├── mappers.ts
│   ├── permissions.ts
│   ├── queries.ts
│   └── validation.ts
├── constants.ts
├── schemas.ts
├── types.ts
└── utils.ts
```

Server-only modules must include `server-only` where appropriate and must not be imported into client bundles.

## 12.2 Page files

```text
src/app/observations/page.tsx
src/app/observations/all/page.tsx
src/app/observations/new/page.tsx
src/app/observations/[observationId]/page.tsx
src/app/observations/[observationId]/edit/page.tsx
src/app/observations/loading.tsx
src/app/observations/error.tsx
```

The current 1,400-line page is removed after parity is achieved. Do not keep a second legacy implementation indefinitely.

## 12.3 React Query

The project already provides `QueryClientProvider` in `src/app/providers.tsx`. Use it for Observation data.

Suggested query keys:

```ts
observationKeys.all
observationKeys.list(filters)
observationKeys.summary
observationKeys.detail(id)
observationKeys.availableForms(staffId)
observationKeys.staff
```

Mutation invalidation:

- Create: invalidate summary and lists.
- Save answer: update detail cache and progress; avoid invalidating full list on every keystroke.
- Submit: invalidate detail, summary, and lists.
- Acknowledge: invalidate detail, summary, lists, and notifications.
- Reopen/reassign: invalidate detail, summary, and lists.

## 12.4 Type normalization

Eliminate component-level fallbacks such as:

```ts
answer.indicatorId ?? answer.indicator_id
```

All server mappers return camelCase DTOs. React components consume strict types without `any`.

## 12.5 Status presentation

Centralize status metadata:

```ts
export const OBSERVATION_STATUS = {
  draft: {
    label: "Draft",
    description: "Manager is completing the observation",
  },
  submitted: {
    label: "Awaiting acknowledgement",
    description: "Staff review is required",
  },
  acknowledged: {
    label: "Completed",
    description: "Staff has acknowledged the observation",
  },
} as const;
```

Use icon, text, and color together. Never rely only on color.

---

## 13. Notifications

## 13.1 Notification events

| Event | Recipient | Message intent |
|---|---|---|
| Created by admin and assigned to manager | Assigned manager | New observation draft assigned |
| Submitted | Subject staff | Observation ready to review |
| Acknowledged | Assigned manager | Staff acknowledged result |
| Acknowledged | Admin, subject to preferences | Observation completed |
| Reopened | Assigned manager and subject staff | Observation reopened with reason |
| Manager reassigned | Old and new manager | Assignment changed |

## 13.2 Link targets

- Manager assignment: `/observations/[id]/edit`
- Staff submission: `/observations/[id]`
- Manager acknowledgement: `/observations/[id]?tab=activity`
- Reopen: manager `/edit`, staff `/detail`

Links must use stable observation routes rather than `/observations` without an identifier.

## 13.3 Notification timing

Send only after the database transaction commits. Notification failures must be logged and must not roll back the lifecycle transition.

---

## 14. Accessibility and Responsive Requirements

## 14.1 Accessibility

- Every input has an associated visible label.
- Required questions expose `aria-required`.
- Save state changes use an `aria-live="polite"` region.
- Error summaries receive focus after failed submit validation.
- Dialogs use existing accessible Radix/shadcn components.
- Status badges include readable text.
- Table actions are keyboard accessible.
- Section navigation supports keyboard focus and visible focus rings.
- Do not use placeholder text as the only label.
- Date values use semantic text and do not rely only on relative time.

## 14.2 Responsive breakpoints

### Mobile

- Single-column cards
- Filters in Sheet
- Section navigation in Sheet/select
- Sticky bottom action bar
- No nested scroll container for the form

### Tablet

- Responsive list or cards
- Editor uses main column plus collapsible section navigation

### Desktop

- Full table
- Three-region editor
- Sticky progress sidebar

## 14.3 Global mobile navigation

The header currently hides navigation under `md` without a replacement. Add a mobile menu using `Sheet` before declaring the Observation workspace mobile-ready.

---

## 15. Error Handling

Define consistent user-visible states:

| Failure | UI behavior |
|---|---|
| List request fails | Inline error panel with Retry; do not show empty state |
| Detail 404 | Not-found view with link to observations |
| Detail 403 | Permission-denied view without leaking metadata |
| Answer save fails | Keep local value, mark Save failed, offer Retry |
| Submit validation fails | Structured incomplete-question summary |
| Submit network fails | Keep draft editable; show retryable toast/dialog error |
| Acknowledge fails | Keep action available; show error |
| Notification fails after mutation | Mutation succeeds; log failure; optional non-blocking admin warning |

API errors should include stable `code` values for expected failures.

---

## 16. Testing Strategy

## 16.1 Unit tests

Add tests for:

- Lifecycle transition rules
- Permission resolution
- Progress calculation
- Required-answer validation
- Aging/overdue calculation
- Status mapping
- Query schema parsing
- DTO mapping from SQL rows

## 16.2 API integration tests

Minimum scenarios:

### List

- Staff sees only own records.
- Manager sees only assigned records.
- Director/admin sees organisation records.
- Filters combine correctly.
- Pagination totals are correct.
- Answers are absent from list payload.
- Draft progress is hidden from staff/director.

### Detail

- Assigned manager sees draft answers.
- Staff cannot retrieve draft answers.
- Director cannot retrieve draft answers.
- Staff sees submitted/completed own answers.
- Unrelated user receives 403.

### Save answer

- Only assigned manager/admin.
- Draft only.
- Indicator must belong to rubric.
- Scale bounds enforced.
- Choice option enforced.
- Progress returned correctly.

### Submit

- Blocks incomplete required indicators.
- Allows optional indicators to remain empty.
- Creates exactly one activity event.
- Sets timestamps.
- Staff notification invoked.

### Acknowledge

- Subject only.
- Submitted only.
- Idempotent repeat behavior.
- Creates activity.

### Reopen

- Admin only.
- Reason required.
- Clears timestamps.
- Preserves answers.
- Creates activity.

## 16.3 Component tests

- Filter changes update URL.
- Mobile filter Sheet applies filters.
- Save state does not show success after failure.
- Submit dialog lists incomplete questions.
- Staff draft detail does not render responses.
- Role-aware buttons appear correctly.
- Status stepper reflects timestamps.

## 16.4 End-to-end flows

1. Manager creates → completes → submits.
2. Staff opens notification → reviews → acknowledges.
3. Admin monitors completed item.
4. Admin reopens completed item → manager edits → resubmits → staff re-acknowledges.
5. Manager encounters failed autosave → retries successfully.
6. Mobile staff acknowledges an observation.
7. Search/filter/pagination survives reload and Back/Forward navigation.

## 16.5 Non-functional validation

- Run ESLint on changed files.
- Run TypeScript/build validation.
- Run Lighthouse accessibility audit on overview, list, detail, and editor.
- Test at approximately 375 px, 768 px, 1280 px, and 1440 px widths.
- Seed or generate enough observations to validate pagination and list performance.

---

## 17. Delivery Phases

## Phase 0 — Foundations and product-safe migration

### Work

- [x] Add schema fields and migration.
- [x] Add required flag to indicators, including the existing rubric editor toggle.
- [x] Add deprecated-status migration (`pending` → `draft`; `reviewed` → `submitted`/`acknowledged`).
- [x] Introduce domain types, Zod schemas, permissions, lifecycle helper, progress calculator, and required-answer validation.
- [x] Add server-side tests for permissions, transitions, and completion semantics.

### Acceptance criteria

- [x] Existing records remained readable after applying the migration locally and exercising manager/admin list, summary, and detail APIs. Staging deployment verification is still required before production.
- [x] No Observation API code creates `pending` or `reviewed`.
- [x] Progress calculation handles precreated zero-value answer rows.
- [x] Staff/director draft response privacy is enforced server-side in list/detail paths.

### Dependencies

None.

---

## Phase 1 — API list, summary, and stable detail foundation

### Work

- [x] Refactor `GET /api/observations` to paginated summary DTO.
- [x] Implement `/api/observations/summary`.
- [x] Add server-derived permissions and progress to the stable nested detail response, with temporary flat aliases for the legacy page.
- [x] Add search, filters, sorting, pagination, progress aggregation, and role-aware summary counts.
- [x] Add stable notification link targets after `/observations/[id]` UI exists.

### Acceptance criteria

- [x] List endpoint contains no full answers.
- [x] Filtering and pagination pass automated database-backed integration coverage for admin, director, manager, and staff role scopes and every documented filter.
- [x] Detail API excludes draft answers for staff/director.
- [x] Summary counts pass automated database-backed integration coverage for admin, director, manager, and staff role scopes.

### Dependencies

Phase 0.

---

## Phase 2 — Overview and list UI

### Work

- [x] Build `/observations` overview.
- [x] Build `/observations/all` list.
- [x] Add URL-based filters.
- [x] Add responsive cards and desktop table.
- [x] Update header nested-route active state.
- [x] Add mobile global navigation.

### Acceptance criteria

- [x] Users can identify action-required items from overview.
- [x] Every list item navigates to a stable URL.
- [x] Filters persist through reload.
- [x] No fixed five-column master/detail layout remains on the list route.
- [x] Mobile users can navigate to and within Observations.

### Dependencies

Phase 1.

---

## Phase 3 — Detail report and activity

### Work

- Build `/observations/[id]`.
- Add Summary, Responses, and Activity tabs.
- Add status stepper.
- Add role-aware draft shell.
- Add acknowledgement confirmation.
- Add admin reopen action.

### Acceptance criteria

- Submitted/completed reports are readable without entering editor.
- Staff cannot see draft answers.
- Activity displays every lifecycle transition.
- Reopen and acknowledge actions use confirmations.

### Dependencies

Phases 0–2.

---

## Phase 4 — Focused editor and autosave reliability

### Work

- Build `/observations/[id]/edit`.
- Add section navigation and progress sidebar.
- Implement new answer endpoint.
- Add reliable autosave state machine.
- Add navigation protection.
- Add required-answer review and submit validation.

### Acceptance criteria

- Failed saves never display success.
- Users can jump to incomplete required indicators.
- UI and API enforce identical required-answer rules.
- Form uses document scrolling rather than a `50vh` nested scroll area.
- Editor is usable on mobile.

### Dependencies

Phases 0–3.

---

## Phase 5 — Creation wizard and assignment management

### Work

- Build `/observations/new`.
- Add searchable staff/form/manager selection.
- Add title, description, observation date, and due date.
- Add review step.
- Add admin manager reassignment.
- Change notification behavior so staff is notified on submit, not create.

### Acceptance criteria

- Manager can create only valid department observations.
- Admin can assign a manager.
- No invalid form/staff combination can be created.
- Successful creation redirects to focused editor.
- Staff receives no unfinished-draft notification.

### Dependencies

Phases 0–4.

---

## Phase 6 — Legacy removal, quality, and rollout hardening

### Work

- Remove the legacy all-in-one page implementation.
- Remove old answer endpoint after confirming no callers remain.
- Resolve Observation TypeScript/ESLint warnings.
- Complete accessibility and responsive testing.
- Add performance checks with realistic data volume.
- Update README documentation links.

### Acceptance criteria

- One implementation path remains.
- Build and lint pass for changed scope.
- Core end-to-end flows pass.
- No Observation page depends on snake_case/camelCase fallback logic.
- Production migration and rollback steps are documented.

### Dependencies

All earlier phases.

---

## 18. Suggested Work Breakdown

The phases above should be delivered as small, reviewable changes. Suggested pull request boundaries:

1. Observation schema migration and status backfill.
2. Observation domain types, permissions, progress, and lifecycle tests.
3. Paginated list API and summary API.
4. Permission-safe detail API.
5. Overview UI.
6. Filterable list UI and mobile cards.
7. Header nested route and mobile navigation.
8. Detail summary/response/activity UI.
9. Acknowledge/reopen confirmations and APIs.
10. Answer endpoint and autosave hooks.
11. Focused editor UI.
12. Submission validation flow.
13. Creation wizard and metadata API.
14. Manager reassignment.
15. Legacy removal, docs, and final QA.

Avoid combining schema migration, complete UI replacement, and legacy deletion in one pull request.

---

## 19. Rollout Plan

### 19.1 Pre-deployment

- Back up production database.
- Count records by status.
- Inspect records in `pending` and `reviewed`.
- Confirm all observation templates have valid indicators.
- Confirm department and manager assignments.
- Run migration against a staging copy.

### 19.2 Deployment sequence

1. Deploy additive schema migration and backward-compatible API code.
2. Deploy new overview/list/detail routes.
3. Deploy editor and wizard.
4. Monitor errors and notification links.
5. Remove legacy page and endpoint only after production validation.

### 19.3 Feature flag recommendation

If the project has no feature flag infrastructure, use a temporary environment variable:

```text
NEXT_PUBLIC_OBSERVATION_WORKSPACE_V2=true
```

Use it only during rollout. Remove the flag and legacy path after stabilization; do not make it permanent.

### 19.4 Rollback

- UI rollback: disable V2 flag and route users to legacy page while APIs remain backward compatible.
- API rollback: retain additive columns; do not attempt destructive schema rollback during incident response.
- Status migration rollback requires a recorded pre-migration export because the original semantic meaning of deprecated statuses may not be recoverable automatically.

---

## 20. Observability

Add structured server logs for:

- Observation created
- Answer save failure
- Submit validation failure
- Submission success
- Acknowledgement success/failure
- Reopen success/failure
- Notification failure
- Permission denial

Do not log response text, notes, scores, or other sensitive observation content.

Recommended metrics if telemetry exists:

- List endpoint latency
- Detail endpoint latency
- Answer save failure rate
- Average draft age
- Average submitted-to-acknowledged duration
- Overdue observation count

---

## 21. Definition of Done

The revamp is complete when all of the following are true:

### Navigation

- [ ] `/observations` is an overview, not an embedded editor.
- [ ] `/observations/all` supports URL-based filters and pagination.
- [ ] Every observation has a stable detail URL.
- [ ] Editing has a dedicated URL.
- [ ] Mobile global navigation exists.

### Workflow

- [ ] Only `draft`, `submitted`, and `acknowledged` are produced.
- [ ] Required indicators block submission when incomplete.
- [ ] Staff acknowledgement is confirmed in a dialog.
- [ ] Admin reopening is implemented with a reason.
- [ ] Every transition creates activity.

### Security

- [ ] Staff cannot retrieve draft answers.
- [ ] Directors cannot retrieve draft answers.
- [ ] Assigned-manager and department permissions are enforced server-side.
- [ ] List payloads do not expose answers.

### Editor

- [ ] Autosave has reliable state feedback.
- [ ] Failed saves remain visible and retryable.
- [ ] Navigation warns on unsafe unsaved state.
- [ ] Section and overall progress are displayed.
- [ ] Mobile editor is usable without nested scroll traps.

### Monitoring

- [ ] Overview shows role-aware counts.
- [ ] Needs-attention queue works.
- [ ] Overdue and stale rules are visible.
- [ ] Directors/admins can monitor organisation progress.

### Quality

- [ ] Observation code uses normalized camelCase DTOs.
- [ ] No relevant `any` warnings remain in the new feature.
- [ ] API integration tests cover role permissions and transitions.
- [ ] Core end-to-end workflows pass.
- [ ] Accessibility and responsive checks pass.
- [ ] Legacy all-in-one implementation is removed.

---

## 22. Initial Implementation Priority

If delivery must be staged by user impact, use this exact order:

1. Server-side draft privacy and lifecycle cleanup.
2. Paginated list and stable detail routes.
3. Role-aware overview and needs-attention queue.
4. Focused editor with reliable autosave.
5. Required-answer submission validation.
6. Creation wizard and dates.
7. Admin reopen/reassign controls.
8. Director analytics refinement.
9. Legacy removal and final hardening.

This order fixes the highest-risk permission and scalability issues before investing in visual polish.

---

## 23. Implementation Progress

### 2026-07-18 — Phase 0 foundation and draft privacy

Completed:

- Added migration `prisma/migrations/20260718000000_observation_revamp_foundation/migration.sql` with observation dates, due/reopen timestamps, required indicators, activity event types, indexes, and deprecated-status backfill.
- Updated `prisma/schema.prisma` for the additive fields and indexes.
- Added the shared observation domain layer under `src/features/observations/`:
  - Canonical and legacy status types.
  - Zod schemas for statuses and answer inputs.
  - Central permission calculation with role precedence and draft-response privacy.
  - Central lifecycle transition validation.
  - Answer completion, required-indicator validation, and progress calculation.
- Added focused server tests covering draft privacy, multi-role precedence, allowed transitions, legacy status normalization, invalid choice values, and zero-score placeholder rows.
- Changed `GET /api/observations` so list payloads no longer query or return full answers.
- Changed `GET /api/observations/[id]` so answers are not queried when the actor cannot view responses; added server-derived `permissions` and `progress` fields while retaining temporary legacy field aliases for the existing page.
- Changed submit and acknowledge transitions so status/timestamp updates and activity insertion are transactional.
- Changed submit validation to return `422 INCOMPLETE_REQUIRED_INDICATORS` with section/indicator details.
- Hardened the legacy answer endpoint so only assigned managers/admins can edit drafts, indicators must belong to the observation rubric, and values are validated by question type/options.
- Added the `Required before submission` toggle and Required/Optional badge to the existing observation form editor.
- Added `npm run test:observations` for the focused domain suite.
- Implemented the Phase 1 list/summary server foundation:
  - `GET /api/observations` now returns `{ data, pagination, summary }` with no answer payloads.
  - Added forgiving validation for all documented list query parameters.
  - Added role-scoped search, filters, sorting, pagination, SQL progress aggregation, overdue/stale rules, and next-action derivation.
  - Added `GET /api/observations/summary` with counts, needs-attention, recent, and pipeline data.
  - Added shared aging constants and a shared query service so list and summary permission rules remain aligned.
  - Added a temporary compatibility mapper so the existing all-in-one page can consume the new list envelope during migration.
- Kept notification links on `/observations` until the stable detail UI route exists, avoiding premature broken links.

Validation completed:

- `npm run test:observations` — 7 tests passed, including invalid list-query fallback behavior.
- `npx prisma validate` and `npx prisma generate` — schema valid and client generated.
- `npx tsc --noEmit --pretty false` — passed.
- `npm run build` — production build passed; Next.js reported existing repository-wide lint warnings only.
- Targeted ESLint — no errors; legacy Observation API files still contain existing `no-explicit-any` warnings to resolve during Phase 6.

Database snapshot before migration:

- Inspected local PostgreSQL 16 database `proofpoint` on 2026-07-18.
- Database size: 14 MB.
- Records: 74 users, 23 rubric templates, 92 observations, and 3,487 observation answers.
- Observation statuses: 43 `acknowledged`, 49 `pending`; one observation has no assigned manager.
- Confirmed the revamp migration is not applied: `observation_date`, `due_at`, `reopened_at`, and `rubric_indicators.is_required` are absent.
- Created validated custom-format backup `backups/proofpoint-pre-observation-revamp-20260718T061737Z.dump` using PostgreSQL 16 `pg_dump`.
- Backup size: 361,074 bytes; `pg_restore --list` produced 291 entries.
- SHA-256: `f263a5f74c7793208fb3bbe4d0eeb47d1b284f6ad5ef8fc0429ab411c4bfd1f3`.
- Stored checksum and table-of-contents beside the dump; `/backups/` is excluded from Git.

Not yet completed:

- Apply the tested migrations to a staging database and repeat record-count/API verification before production deployment.
- Interactive browser smoke testing for the new Phase 2 routes when the shared Chrome automation profile is available.
- New overview/list/detail/editor/wizard routes and legacy page removal.
- Admin reopen/reassign endpoints and creation notification timing changes.

### 2026-07-18 — Local Phase 0 deployment test

Deployment setup:

- Applied `20260718000000_observation_revamp_foundation` to the local PostgreSQL 16 database using `prisma migrate deploy`.
- Local deployment testing exposed older schema drift: migration `20260520000001_fix_observations_schema` had removed `observations.type`, `observations.title`, and `observations.description` even though Prisma and the revamp APIs require them.
- Added and applied corrective additive migration `20260718000001_restore_observation_metadata`.
- Built Docker image `proofpoint-phase0-test:local` from the current workspace.
- Started isolated container `proofpoint-phase0-local` on `http://localhost:3061`, connected to the existing local PostgreSQL/MinIO network.
- Disabled automatic seeding and email delivery for the deployment test. The existing application container on port `3060` was not replaced.

Database verification after migration:

- Prisma reports 17 migrations and no pending migration.
- Record counts remained unchanged: 74 users, 23 rubric templates, 92 observations, and 3,487 observation answers.
- Deprecated statuses were removed from live rows: 49 `pending` records became `draft`; 43 records remain `acknowledged`; zero `pending`/`reviewed` rows remain.
- Confirmed observation metadata/date columns, indicator `is_required`, and activity `event_type` exist.
- All 247 existing indicators defaulted to required; no optional indicators existed at migration time.

Deployment smoke-test results:

- Container startup and automatic `prisma migrate deploy` passed with no pending migration.
- `/`, `/auth`, and `/observations` returned HTTP 200.
- Unauthenticated `/api/observations` and `/api/observations/summary` returned HTTP 401.
- Authenticated manager session:
  - Paginated draft list returned HTTP 200 with 19 visible drafts and two pages.
  - Summary returned HTTP 200 with role-scoped counts and five needs-attention records.
  - Draft detail returned HTTP 200 with `canViewResponses`, edit/submit permissions, answers, and progress.
- Authenticated admin/director session:
  - Organisation draft list returned HTTP 200 with 49 drafts and five pages.
  - Summary returned HTTP 200 with organisation counts, needs-attention, recent, and pipeline data.
  - Draft detail returned HTTP 200 with admin response/edit/reassign permissions.
- Staff/director draft-response privacy remains covered by the focused server test suite; a pure director credential was not available for a non-mutating deployed-session test.
- `npm run test:observations` passed all seven tests after migration/query fixes.
- `npx tsc --noEmit --pretty false` passed.
- Final container logs contained no application/database errors after the successful smoke-test run.

### 2026-07-18 — Phase 1 API completion

Completed:

- Added shared list/summary DTOs under `src/features/observations/types.ts`.
- Extracted `queryObservationSummary` into the shared server query layer so list and summary routes/tests use identical role-scoping rules.
- Changed `GET /api/observations/[id]` to return the stable `{ observation, permissions }` envelope while retaining temporary flat aliases for the legacy page.
- Ensured draft detail responses omit the `answers` property entirely when `canViewResponses` is false.
- Added missing normalized detail metadata: title, description, observation date, due date, reopened date, and activity.
- Updated the legacy observation page to prefer the nested `observation` payload.
- Added database-backed integration fixtures covering admin, director, manager, and staff visibility; all documented list filters; pagination; sorting; draft progress privacy; list answer exclusion; summary deltas; attention/recent limits; and pipeline counts.
- Added `npm run test:observations:integration`; the suite loads `.env`, creates uniquely prefixed fixtures, and removes them after execution.

Validation completed:

- `npm run test:observations` — 7 tests passed.
- `npm run test:observations:integration` — 1 database-backed integration test passed.
- `npx tsc --noEmit --pretty false` — passed.

### 2026-07-18 — Phase 2 overview and list workspace

Completed:

- Replaced the legacy `/observations` master/detail page with a role-aware overview containing summary cards, pipeline distribution, needs-attention records, recent observations, and role-specific actions.
- Added `/observations/all` with URL-backed search, status/department/manager/form/date/action/overdue filters, sorting, page-size selection, and pagination.
- Added responsive mobile observation cards and the full desktop table contract.
- Added shared React Query keys/fetchers, strict client DTOs, status metadata, formatting utilities, URL filter state, and reusable observation components under `src/features/observations/`.
- Added loading and error boundaries for the observation route group.
- Added `/observations/[observationId]` as a stable privacy-safe detail shell so list and notification links do not lead to broken URLs before Phase 3.
- Preserved the legacy creation/runtime page temporarily at `/observations/new` until the Phase 5 wizard and Phase 4 editor replace it.
- Updated observation email links to target `/observations/[observationId]`.
- Updated the global header so nested observation routes remain active and mobile users receive a role-aware navigation Sheet.

Validation completed:

- `npx tsc --noEmit --pretty false` — passed.
- Targeted ESLint for all new Phase 2 files and `Header.tsx` — passed with no warnings.
- `npm run test:observations` — 7 tests passed.
- `npm run test:observations:integration` — 1 database-backed integration test passed.
- `npm run build` — production build passed and generated `/observations`, `/observations/all`, `/observations/new`, and `/observations/[observationId]`.
- Interactive browser validation was not run because the shared Chrome automation profile was locked by another browser process.

Issues found and fixed during deployment testing:

1. Missing observation metadata columns caused list/summary HTTP 500 responses; fixed with the corrective migration.
2. Manager role-scoped SQL bound the actor parameter twice, causing PostgreSQL parameter inference/bind failures; fixed by reusing the visibility parameter for action rules.

Local test environment status:

- The migrated local database remains active and can be rolled back from `backups/proofpoint-pre-observation-revamp-20260718T061737Z.dump` if needed.
- The isolated tested container remains available at `http://localhost:3061` as `proofpoint-phase0-local`.

### 2026-07-18 — Phase 4 focused editor and autosave reliability

Completed:

- Replaced the `/observations/[observationId]/edit` bridge redirect with a dedicated focused editor that uses document scrolling and a responsive three-region desktop layout.
- Added desktop section navigation, mobile section selection, required-completion counts, completion/save-failure indicators, and jumps to the first incomplete required indicator.
- Added strict SCALE, TEXT, and CHOICE controls with evidence guidance, required markers, per-item save state, and the same shared completion rules used by server submission validation.
- Added a typed `PUT /api/observations/[id]/answers/[indicatorId]` endpoint with draft/permission checks, rubric membership validation, discriminated answer payloads, transactional upsert, status locking against submit races, normalized answer timestamps, and recalculated progress.
- Added a reliable autosave state machine with approximately 700 ms text/note debounce, immediate choice saves, valid scale save on blur/debounce, stale request cancellation/supersession, retained failed local values, item/page retries, and React Query detail-cache updates without list invalidation on every save.
- Added navigation protection for browser unload, internal links, and browser history while answers are unsaved, saving, or failed.
- Added the review-and-submit dialog with required completion, incomplete indicators grouped by section, optional unanswered count, save failures, jump-to-indicator actions, and submit blocking until all required answers are valid and safely saved.
- Added desktop and mobile sticky actions for summary navigation, save retry, save status/last-save time, and review/submit.
- Added typed answer client contracts and unit coverage for the stable per-indicator `PUT` request.

Validation completed:

- `npm run test:observations` — 16 tests passed.
- Targeted ESLint for all Phase 4 files — passed with no warnings.
- `npx tsc --noEmit --pretty false` — passed when run after the production build; an earlier parallel run collided with `.next/types` regeneration.
- `npm run build` — production build passed and generated `/observations/[observationId]/edit` plus `/api/observations/[id]/answers/[indicatorId]`.
- `git diff --check` — passed.

Not run:

- Database-backed integration tests were not run because Phase 4 did not have authenticated route harness coverage for the new endpoint in the current integration suite.
- Interactive browser validation was not run in this execution.

### 2026-07-20 — Phase 5 creation wizard and assignment management

Completed:

- Replaced the legacy `/observations/new` implementation with a responsive four-step creation wizard for staff, form, details/assignment, and final review.
- Added searchable staff and manager comboboxes, searchable eligible form cards, dependent form reset/loading, form workflow/section/indicator metadata, and actionable no-form guidance for managers and administrators.
- Added optional title/description/observation date, required due date, default title generation, manager/admin assignment behavior, date validation, review-time notification summary, meaningful-input unload protection, and successful redirect to the focused editor.
- Hardened staff and available-form lookup endpoints with manager/admin access checks, active-user/staff-role filtering, manager department scoping and self-exclusion, active template/workflow assignment filtering, and normalized creation data.
- Rebuilt `POST /api/observations` with server-side staff, department, form/workflow, active manager, self-assignment, title/description, observation date, and due-date validation.
- Made draft creation transactional, records the creation activity, avoids legacy zero-value answer rows, and no longer notifies staff while the observation is unfinished.
- Added assigned-manager notification only when the creator and assigned manager differ; staff notification remains on submit through the existing submit endpoint.
- Added `PATCH /api/observations/[id]` for draft metadata updates and admin-only manager reassignment, including active-manager validation, audit activity, and old/new manager notifications.
- Added an admin reassignment dialog to observation detail with searchable active manager selection and React Query cache invalidation.
- Added typed creation, lookup, manager, and update client contracts in the observation feature API layer.

Validation completed:

- Targeted ESLint for all Phase 5 files — passed with no warnings.
- `npm run test:observations` — 16 tests passed.
- `npx tsc --noEmit --pretty false` — passed.
- `npm run build` — production build passed and generated `/observations/new`, `/api/observations`, `/api/observations/staff`, `/api/observations/available-forms`, and `/api/observations/[id]`.
- `git diff --check` — passed.

Not run:

- `npm run test:observations:integration` could not start because `TEST_DATABASE_URL` is not configured. The test runner correctly refused to use the primary `DATABASE_URL`.
- Interactive browser validation was not run in this execution.

### 2026-07-20 — Phase 5 deployed QA

Environment:

- Built the current working tree into an isolated Docker image and ran it as `proofpoint-phase5-qa` on `http://localhost:3061`; the existing `proofpoint-app` container on port `3060` was not modified.
- Connected the QA container to the local PostgreSQL/MinIO network with email delivery disabled.
- Created four disposable same-department identities (admin, two managers, and staff) with a valid active role/workflow/form assignment. All QA users and cascade-owned observations were deleted after validation, and the QA container/image were removed.

Deployed API/database matrix — 16 assertions passed:

- Disposable manager, administrator, and staff authentication.
- Manager staff lookup department scoping and self-exclusion.
- Administrator active-staff lookup.
- Eligible form workflow, section-count, and indicator-count data.
- Required staff selection for form lookup.
- Rejection of past due dates and due dates before observation dates.
- Rejection of invalid staff/form combinations.
- Manager draft creation with trimmed metadata, creation activity, and no legacy placeholder answer rows.
- Staff access to draft metadata with responses omitted.
- Manager reassignment denial.
- Administrator creation with assigned active manager.
- Subject-as-manager rejection.
- Administrator reassignment persistence and activity.
- Old-manager access removal and new-manager edit access.
- Authenticated `/observations/new` delivery from the current Phase 5 bundle.

Interactive browser validation completed:

- Desktop manager wizard: required step messages, searchable staff/form selection, form metadata, generated title, fixed manager assignment, date controls and due-date requirement, review summary, draft privacy copy, back/forward state retention, meaningful-input unload warning, draft creation, and redirect to the focused editor.
- Mobile administrator wizard at a 390 × 844 touch viewport: mobile header/navigation, stacked wizard controls, searchable staff/form/manager selection, and usable action controls.
- Administrator detail: responsive reassignment action and searchable manager dialog.
- Browser network checks returned HTTP 200 for staff, manager, eligible-form, detail, and route requests used by the tested flows.

Issues found and fixed during QA:

1. `POST /api/observations` returned HTTP 500 when `workflowId` was omitted because PostgreSQL inferred incompatible parameter types. The optional workflow filter now explicitly uses the schema's text ID type; the full deployed matrix passed after rebuilding.
2. Browser accessibility diagnostics reported an unlabeled searchable manager input and a combobox without an accessible label. Wizard/reassignment command inputs now have explicit names and accessible labels, and the reassignment combobox exposes an accessible name. The rebuilt mobile flow reported no console errors, warnings, or browser issues.

Post-QA validation:

- Targeted ESLint for the corrected creation route and wizard/reassignment components — passed.
- `npx tsc --noEmit --pretty false` — passed.
- `npm run test:observations` — 16 tests passed.
- Rebuilt production Docker image successfully after each correction.
- `git diff --check` — passed.

### 2026-07-20 — Phase 6 legacy removal and rollout hardening

Completed:

- Confirmed `/observations` is the role-aware overview and retained it as the single canonical implementation; removed the obsolete `POST /api/observations/answer` route after verifying no callers remained.
- Removed Observation API `any` usage and raw snake_case response handling from detail, answer-save, submit, and acknowledgement routes; route contracts now expose camelCase fields only.
- Added a test-only Observation authentication seam, guarded by `NODE_ENV=test`, and permanent route integration coverage for department restrictions, invalid form/staff combinations, draft privacy, creation, answer saving, submission, staff report visibility, acknowledgement, reassignment, reopening, and canonical response shapes.
- Made the integration runner force-reset only the separately validated disposable `TEST_DATABASE_URL` from the current Prisma schema before each run.
- Added a realistic-volume performance command that provisions 1,000 observations and a 200-indicator rubric, checks list/summary/detail query budgets, and prints an analyzed PostgreSQL query plan.
- Added autosave/error live-region announcements, score error associations, and reduced-motion-aware editor navigation.
- Added production rollout/rollback and QA runbooks, including environment requirements, smoke tests, monitoring signals, accessibility, responsive, and performance procedures; linked them from the README.

Validation completed:

- `npm run test:observations` — 16 tests passed.
- `npm run test:observations:integration` — 2 database-backed suites passed against a disposable reset database.
- `npx tsc --noEmit --pretty false` — passed during Phase 6 implementation.
- Targeted Observation ESLint — passed with no warnings during Phase 6 implementation.

Deployed smoke validation completed:

- Built the current working tree as `proofpoint-phase6-smoke:local` and ran it in an isolated container on `http://localhost:3061`; the existing application container was not modified.
- Confirmed `prisma migrate deploy` had no pending production migrations and ran with auto-seeding and email delivery disabled.
- Authenticated disposable manager, staff, and administrator accounts through the real credentials flow.
- Verified manager department scoping, cross-department denial, eligible form metadata, draft creation, staff draft privacy, incomplete submission rejection, SCALE/TEXT/CHOICE answer saves, submission, staff report visibility, acknowledgement, administrator reassignment activity, reopening, restored draft privacy, overview/list consistency, and canonical route availability.
- Verified the removed legacy answer route returns HTTP 405 while overview, list, creation, detail, and editor routes return HTTP 200.
- Verified desktop editor labels and autosave live regions, mobile creation layout/navigation, keyboard focus trapping, Escape close, and focus restoration. Browser console checks reported no errors, warnings, or issues; observed page/API network requests returned HTTP 200.
- Fixed a production-schema compatibility issue discovered by the smoke test by comparing optional workflow IDs as text on both sides; both fresh-schema integration tests and the production-shaped deployed flow passed afterward.
- Removed all disposable database records, browser credentials, container, and image after validation.

Remaining operator validation:

- Execute the documented full screen-reader matrix and color-contrast audit before production release.
- Repeat the rollout smoke tests against staging after `npm run db:migrate:deploy`.
