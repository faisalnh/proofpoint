"use client";

// src/app/observations/page.tsx
// Milestone 4 + Milestone 5: Manager Observation Runtime + Staff Acknowledgement
//
// Milestone 4 AC (preserved):
//   ✓ Observation is created by manager, not staff.
//   ✓ Staff does not fill the form (read-only view for staff).
//   ✓ Manager cannot use workflows not assigned to the staff's role.
//   ✓ Manager can create observation for staff.
//   ✓ Manager selects observation type (workflow/rubric).
//   ✓ Manager fills form.
//   ✓ Manager submits.
//   ✓ Staff is notified (via API) and can acknowledge.
//
// Milestone 5 AC (new):
//   ✓ Staff cannot edit scores.
//   ✓ Staff can only acknowledge observations where they are the subject.
//   ✓ Manager/admin can see acknowledgement status.
//   ✓ Staff can view observation result (read-only).
//   ✓ Staff can acknowledge → status updates to acknowledged.
//   ✓ Audit trail records acknowledgement (shown in Status History).

import { useEffect, useState, useCallback } from "react";
import { useSession } from "next-auth/react";
import { Header } from "@/components/layout/Header";
import {
  Loader2,
  ClipboardList,
  CheckCircle2,
  Clock,
  Send,
  Eye,
  ChevronRight,
  User,
  BookOpen,
  Plus,
  X,
  AlertCircle,
  Shield,
  FileText,
  Lock,
  History,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

// ─── Types ────────────────────────────────────────────────────────────────────

type ObservationStatus =
  | "draft"
  | "pending"
  | "submitted"
  | "reviewed"
  | "acknowledged";

interface Observation {
  id: string;
  status: ObservationStatus;
  staffId: string;
  managerId: string | null;
  rubricId: string;
  workflowDefinitionId?: string | null;
  submittedAt: string | null;
  acknowledgedAt: string | null;
  staff?: {
    id: string;
    email: string;
    profile?: {
      fullName: string | null;
      departmentId?: string | null;
      department?: { id: string; name: string } | null;
    };
  };
  unit?: { id: string; name: string } | null;
  manager?: {
    id: string;
    email: string;
    profile?: { fullName: string | null };
  };
  rubric?: { id: string; name: string };
  answers?: Answer[];
}

interface ObservationDetail extends Omit<Observation, "rubric"> {
  rubric?: {
    id: string;
    name: string;
    sections: Section[];
  };
  activity?: StatusHistory[];
}

interface Section {
  id: string;
  name: string;
  weight: string | null;
  indicators: Indicator[];
}

interface Indicator {
  id: string;
  name: string;
  description?: string | null;
  questionType?: string | null;
  scoreOptions?: string[] | null;
  isRequired?: boolean;
}

interface Answer {
  id: string;
  indicatorId: string;
  score: number;
  note?: string | null;
  evidence?: string | null;
  textValue?: string | null;
  selectedOption?: string | null;
}

interface StatusHistory {
  id: string;
  statusFrom: string;
  statusTo: string;
  notes: string | null;
  createdAt: string;
  updatedBy?: {
    id: string;
    email: string;
    profile?: { fullName: string | null };
  };
}

interface UserData {
  id: string;
  email: string;
  profile?: { fullName: string | null };
  roles?: string[];
}

interface RubricData {
  id: string;
  name: string;
  workflowId?: string | null;
  workflowName?: string | null;
}

// ─── Hook: session + role ─────────────────────────────────────────────────────

function useCurrentUser() {
  const { data: session, status } = useSession();
  const isLoading = status === "loading";

  if (!session?.user) {
    return {
      currentUser: null,
      roles: [] as string[],
      isManager: false,
      isStaff: false,
      isAdmin: false,
      isDirector: false,
      isLoading,
    };
  }

  const roles: string[] = (session.user as any).roles ?? [];

  return {
    currentUser: {
      id: (session.user as any).id as string,
      email: session.user.email ?? "",
      name: session.user.name ?? null,
      roles,
    },
    roles,
    isManager: roles.includes("manager") || roles.includes("admin"),
    isStaff:
      roles.includes("staff") &&
      !roles.includes("manager") &&
      !roles.includes("admin"),
    isAdmin: roles.includes("admin"),
    isDirector: roles.includes("director"),
    isLoading,
  };
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fullName(u?: {
  email: string;
  profile?: { fullName: string | null } | null;
}) {
  return u?.profile?.fullName || u?.email || "—";
}

function formatDate(d: string | null | undefined) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// ─── Status Badge ─────────────────────────────────────────────────────────────

const STATUS_CONFIG: Record<string, { label: string; icon: any; cls: string }> =
  {
    draft: {
      label: "Draft (Manager filling)",
      icon: Clock,
      cls: "bg-zinc-100 text-zinc-600 border-zinc-200",
    },
    submitted: {
      label: "Submitted (Awaiting ack)",
      icon: Send,
      cls: "bg-blue-50 text-blue-700 border-blue-200",
    },
    reviewed: {
      label: "Reviewed",
      icon: Eye,
      cls: "bg-purple-50 text-purple-700 border-purple-200",
    },
    acknowledged: {
      label: "Acknowledged ✓",
      icon: CheckCircle2,
      cls: "bg-emerald-50 text-emerald-700 border-emerald-200",
    },
  };

function StatusBadge({ status }: { status: string }) {
  const cfg = STATUS_CONFIG[status] ?? {
    label: status,
    icon: Eye,
    cls: "bg-zinc-100 text-zinc-600 border-zinc-200",
  };
  const Icon = cfg.icon;
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border ${cfg.cls}`}
    >
      <Icon className="w-3 h-3" />
      {cfg.label}
    </span>
  );
}

// ─── Answer Input (manager only — staff NEVER sees this) ──────────────────────

function AnswerInput({
  indicator,
  answer,
  disabled,
  onSave,
}: {
  indicator: Indicator;
  answer?: Answer;
  disabled: boolean;
  onSave: (
    indicatorId: string,
    payload: Record<string, unknown>,
  ) => Promise<void>;
}) {
  const qType = indicator.questionType ?? "SCALE";
  const [score, setScore] = useState(
    answer?.score && answer.score > 0 ? answer.score.toString() : "",
  );
  const [note, setNote] = useState(answer?.note ?? "");
  const [textValue, setTextValue] = useState(
    answer?.textValue ?? (answer as any)?.text_value ?? "",
  );
  const [selectedOption, setSelectedOption] = useState(
    answer?.selectedOption ?? (answer as any)?.selected_option ?? "",
  );
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setScore(answer?.score && answer.score > 0 ? answer.score.toString() : "");
    setNote(answer?.note ?? "");
    setTextValue(answer?.textValue ?? (answer as any)?.text_value ?? "");
    setSelectedOption(
      answer?.selectedOption ?? (answer as any)?.selected_option ?? "",
    );
  }, [answer?.score, answer?.note, answer?.textValue, answer?.selectedOption]);

  const handleSave = async () => {
    if (disabled) return;
    setSaving(true);
    try {
      if (qType === "SCALE") {
        const num = Number(score);
        if (!score || isNaN(num)) {
          setSaving(false);
          return;
        }
        await onSave(indicator.id, { score: num, note });
      } else if (qType === "TEXT") {
        await onSave(indicator.id, { textValue });
      } else if (qType === "CHOICE") {
        await onSave(indicator.id, { selectedOption });
      }
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } finally {
      setSaving(false);
    }
  };

  const isFilled =
    qType === "SCALE"
      ? score !== "" && Number(score) > 0
      : qType === "TEXT"
        ? textValue.trim() !== ""
        : selectedOption !== "";

  return (
    <div
      className={`border rounded-xl p-4 mb-3 bg-card transition-colors ${
        isFilled ? "border-border" : "border-border/50 hover:border-border"
      }`}
    >
      <div className="flex items-start justify-between mb-3">
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <div
              className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${isFilled ? "bg-emerald-500" : "bg-muted-foreground/30"}`}
            />
            <p className="font-medium text-foreground text-sm">
              {indicator.name}
            </p>
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground border border-border/50 rounded px-1">
              {qType}
            </span>
          </div>
          {indicator.description && (
            <p className="text-xs text-muted-foreground mt-0.5 ml-3.5">
              {indicator.description}
            </p>
          )}
        </div>
        {saving && (
          <Loader2 className="w-4 h-4 animate-spin text-muted-foreground ml-2 flex-shrink-0" />
        )}
        {saved && !saving && (
          <CheckCircle2 className="w-4 h-4 text-emerald-500 ml-2 flex-shrink-0" />
        )}
      </div>

      {qType === "SCALE" && (
        <div className="flex gap-3 items-start">
          <div className="flex-shrink-0">
            <label className="block text-xs text-muted-foreground mb-1 font-medium">
              Score (1–100)
            </label>
            <Input
              type="number"
              min={1}
              max={100}
              value={score}
              onChange={(e) => setScore(e.target.value)}
              onBlur={handleSave}
              disabled={disabled}
              placeholder="1–100"
              className="w-24"
            />
          </div>
          <div className="flex-1">
            <label className="block text-xs text-muted-foreground mb-1 font-medium">
              Notes
            </label>
            <Textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              onBlur={handleSave}
              disabled={disabled}
              rows={2}
              placeholder="Write observation notes..."
              className="resize-none"
            />
          </div>
        </div>
      )}

      {qType === "TEXT" && (
        <div>
          <label className="block text-xs text-muted-foreground mb-1 font-medium">
            Response
          </label>
          <Textarea
            value={textValue}
            onChange={(e) => setTextValue(e.target.value)}
            onBlur={handleSave}
            disabled={disabled}
            rows={3}
            placeholder="Write your observation here..."
            className="resize-none"
          />
        </div>
      )}

      {qType === "CHOICE" && (
        <div>
          <label className="block text-xs text-muted-foreground mb-1 font-medium">
            Select an option
          </label>
          {indicator.scoreOptions && indicator.scoreOptions.length > 0 ? (
            <div className="flex flex-col gap-2">
              {indicator.scoreOptions.map((opt) => (
                <label
                  key={opt}
                  className="flex items-center gap-2 cursor-pointer"
                >
                  <input
                    type="radio"
                    name={`choice-${indicator.id}`}
                    value={opt}
                    checked={selectedOption === opt}
                    onChange={() => {
                      setSelectedOption(opt);
                      void onSave(indicator.id, { selectedOption: opt });
                    }}
                    disabled={disabled}
                    className="accent-primary"
                  />
                  <span className="text-sm">{opt}</span>
                </label>
              ))}
            </div>
          ) : (
            <Input
              value={selectedOption}
              onChange={(e) => setSelectedOption(e.target.value)}
              onBlur={handleSave}
              disabled={disabled}
              placeholder="Type your choice..."
            />
          )}
        </div>
      )}
    </div>
  );
}

// ─── Read-only Answer View (M5: staff view — NEVER editable) ─────────────────

function AnswerReadOnly({
  indicator,
  answer,
}: {
  indicator: Indicator;
  answer?: Answer;
}) {
  const qType = indicator.questionType ?? "SCALE";
  const textValue = answer?.textValue ?? (answer as any)?.text_value ?? null;
  const selectedOption =
    answer?.selectedOption ?? (answer as any)?.selected_option ?? null;
  const score = answer?.score ?? 0;
  const note = answer?.note;

  const isEmpty =
    (qType === "SCALE" && score <= 0) ||
    (qType === "TEXT" && !textValue) ||
    (qType === "CHOICE" && !selectedOption);

  return (
    <div className="border border-border/50 rounded-xl p-4 mb-3 bg-muted/20">
      <div className="flex items-center gap-2 mb-2">
        <p className="text-sm font-medium text-foreground">{indicator.name}</p>
        <span className="text-[10px] uppercase tracking-wider text-muted-foreground border border-border/50 rounded px-1">
          {qType}
        </span>
      </div>
      {indicator.description && (
        <p className="text-xs text-muted-foreground mb-3">
          {indicator.description}
        </p>
      )}
      {isEmpty ? (
        <p className="text-xs text-muted-foreground italic">
          Not yet filled in by manager
        </p>
      ) : qType === "SCALE" ? (
        <div className="flex gap-6">
          <div>
            <span className="text-xs text-muted-foreground block mb-0.5">
              Score
            </span>
            <span className="text-2xl font-bold text-foreground">{score}</span>
            <span className="text-xs text-muted-foreground ml-1">/ 100</span>
          </div>
          {note && (
            <div className="flex-1">
              <span className="text-xs text-muted-foreground block mb-0.5">
                Notes
              </span>
              <p className="text-sm text-foreground">{note}</p>
            </div>
          )}
        </div>
      ) : qType === "TEXT" ? (
        <p className="text-sm text-foreground">{textValue}</p>
      ) : (
        <p className="text-sm text-foreground font-medium">{selectedOption}</p>
      )}
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function ObservationsPage() {
  const {
    currentUser,
    roles,
    isManager,
    isAdmin,
    isDirector,
    isStaff,
    isLoading: sessionLoading,
  } = useCurrentUser();

  const [observations, setObservations] = useState<Observation[]>([]);
  const [selected, setSelected] = useState<ObservationDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [alert, setAlert] = useState<{
    type: "error" | "success";
    message: string;
  } | null>(null);

  const [staffList, setStaffList] = useState<UserData[]>([]);
  const [managerList, setManagerList] = useState<UserData[]>([]);
  const [rubricList, setRubricList] = useState<RubricData[]>([]);
  const [form, setForm] = useState({
    staffId: "",
    managerId: "",
    rubricId: "",
    workflowId: "",
  });
  const [creating, setCreating] = useState(false);
  const [showForm, setShowForm] = useState(false);

  const showAlert = (type: "error" | "success", message: string) => {
    setAlert({ type, message });
    setTimeout(() => setAlert(null), 5000);
  };

  const fetchObservations = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/observations");
      if (!res.ok) return;
      const json = await res.json();
      const rawList = Array.isArray(json) ? json : json.data;
      const list: Observation[] = Array.isArray(rawList)
        ? rawList.map((item) => ({
            ...item,
            staffId: item.staff?.id ?? item.staffId,
            managerId: item.manager?.id ?? item.managerId ?? null,
            rubricId: item.rubric?.id ?? item.rubricId,
            staff: item.staff
              ? {
                  id: item.staff.id,
                  email: item.staff.email,
                  profile: {
                    fullName: item.staff.fullName ?? item.staff.profile?.fullName ?? null,
                    departmentId: item.department?.id ?? null,
                    department: item.department ?? null,
                  },
                }
              : undefined,
            manager: item.manager
              ? {
                  id: item.manager.id,
                  email: item.manager.email,
                  profile: {
                    fullName: item.manager.fullName ?? item.manager.profile?.fullName ?? null,
                  },
                }
              : null,
            unit: item.department ?? item.unit ?? null,
          }))
        : [];
      setObservations(list);
      if (list.length > 0 && !selected) {
        const requestedId = new URLSearchParams(window.location.search).get(
          "observationId",
        );
        const initial =
          list.find((observation) => observation.id === requestedId) ?? list[0];
        if (initial) loadDetail(initial.id);
      }
    } catch (err) {
      console.error("fetchObservations error:", err);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchRubricsForStaff = useCallback(async (staffId: string) => {
    if (!staffId) {
      setRubricList([]);
      return;
    }
    try {
      const res = await fetch(
        `/api/observations/available-forms?staffId=${staffId}`,
      );
      const json = await res.json();
      setRubricList(Array.isArray(json) ? json : []);
    } catch (err) {
      console.error("fetchRubricsForStaff error:", err);
    }
  }, []);

  const fetchFormData = useCallback(async () => {
    if (!isAdmin && !isManager) return;
    try {
      const requests: Promise<Response>[] = [fetch("/api/observations/staff")];
      if (isAdmin) requests.push(fetch("/api/managers"));

      const [resStaff, resManagers] = await Promise.all(requests);
      const rawStaff = await resStaff.json();
      const rawManagers = resManagers ? await resManagers.json() : [];

      setStaffList(Array.isArray(rawStaff) ? rawStaff : []);
      setManagerList(Array.isArray(rawManagers) ? rawManagers : []);
    } catch (err) {
      console.error("fetchFormData error:", err);
    }
  }, [isAdmin, isManager]);

  const loadDetail = useCallback(async (id: string) => {
    setLoadingDetail(true);
    try {
      const res = await fetch(`/api/observations/${id}`);
      if (!res.ok) return;
      const json = await res.json();
      setSelected(json.observation ?? json);
    } catch (err) {
      console.error("loadDetail error:", err);
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    if (!sessionLoading && currentUser) {
      fetchObservations();
      fetchFormData();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionLoading, currentUser?.id]);

  useEffect(() => {
    if (form.staffId) {
      fetchRubricsForStaff(form.staffId);
      setForm((prev) => ({ ...prev, rubricId: "", workflowId: "" }));
    } else {
      setRubricList([]);
    }
  }, [form.staffId, fetchRubricsForStaff]);

  const handleRubricChange = (rubricId: string) => {
    const found = rubricList.find((r) => r.id === rubricId);
    setForm((prev) => ({
      ...prev,
      rubricId,
      workflowId: found?.workflowId ?? "",
    }));
  };

  // ── Actions ────────────────────────────────────────────────────────────────

  const createObservation = async () => {
    if (!form.staffId || !form.rubricId) {
      showAlert("error", "Please select a staff member and observation form.");
      return;
    }
    setCreating(true);
    try {
      const res = await fetch("/api/observations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          staffId: form.staffId,
          rubricId: form.rubricId,
          workflowId: form.workflowId || undefined,
          managerId: isAdmin
            ? form.managerId && form.managerId !== "self"
              ? form.managerId
              : undefined
            : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        showAlert("error", json.error || "Failed to create observation.");
        return;
      }
      setForm({ staffId: "", managerId: "", rubricId: "", workflowId: "" });
      setShowForm(false);
      showAlert("success", "Observation created. Staff has been notified.");
      await fetchObservations();
      await loadDetail(json.id);
    } catch {
      showAlert("error", "A network error occurred.");
    } finally {
      setCreating(false);
    }
  };

  const saveAnswer = async (
    indicatorId: string,
    payload: Record<string, unknown>,
  ) => {
    if (!selected) return;
    const res = await fetch("/api/observations/answer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        observationId: selected.id,
        indicatorId,
        ...payload,
      }),
    });
    if (!res.ok) {
      const json = await res.json();
      showAlert("error", json.error || "Failed to save answer.");
      return;
    }
    const json = await res.json();
    const raw = json.data;
    const savedAnswer = raw
      ? {
          ...raw,
          indicatorId: raw["indicator_id"] ?? raw.indicatorId ?? indicatorId,
          textValue: raw["text_value"] ?? raw.textValue ?? null,
          selectedOption: raw["selected_option"] ?? raw.selectedOption ?? null,
        }
      : null;
    if (savedAnswer) {
      setSelected((prev) => {
        if (!prev) return prev;
        const existingIdx =
          prev.answers?.findIndex(
            (a) => (a.indicatorId ?? (a as any).indicator_id) === indicatorId,
          ) ?? -1;
        const newAnswers =
          existingIdx >= 0
            ? prev.answers!.map((a, i) =>
                i === existingIdx ? { ...a, ...savedAnswer } : a,
              )
            : [...(prev.answers ?? []), savedAnswer];
        return { ...prev, answers: newAnswers };
      });
    }
  };

  const handleSubmit = async () => {
    if (!selected) return;
    setActionLoading(true);
    try {
      const res = await fetch(`/api/observations/${selected.id}/submit`, {
        method: "PATCH",
      });
      const json = await res.json();
      if (!res.ok) {
        showAlert("error", json.error || "Failed to submit.");
        return;
      }
      showAlert(
        "success",
        "Observation submitted. Staff has been notified and will acknowledge.",
      );
      await fetchObservations();
      await loadDetail(selected.id);
    } catch {
      showAlert("error", "A network error occurred.");
    } finally {
      setActionLoading(false);
    }
  };

  // M5 AC: Staff acknowledges — status submitted → acknowledged
  const handleAcknowledge = async () => {
    if (!selected) return;
    setActionLoading(true);
    try {
      const res = await fetch(`/api/observations/${selected.id}/acknowledge`, {
        method: "PATCH",
      });
      const json = await res.json();
      if (!res.ok) {
        showAlert("error", json.error || "Failed to acknowledge.");
        return;
      }
      showAlert(
        "success",
        "Observation acknowledged. Manager has been notified.",
      );
      await fetchObservations();
      await loadDetail(selected.id);
    } catch {
      showAlert("error", "A network error occurred.");
    } finally {
      setActionLoading(false);
    }
  };

  // ── Computed ───────────────────────────────────────────────────────────────

  const allIndicators =
    selected?.rubric?.sections?.flatMap((s) => s.indicators) ?? [];

  const filledCount = allIndicators.filter((ind) => {
    const answer = selected?.answers?.find(
      (a) => (a.indicatorId ?? (a as any).indicator_id) === ind.id,
    );
    if (!answer) return false;
    const qType = ind.questionType ?? "SCALE";
    if (qType === "SCALE") return (answer.score ?? 0) > 0;
    if (qType === "TEXT")
      return !!(answer.textValue ?? (answer as any).text_value);
    if (qType === "CHOICE")
      return !!(answer.selectedOption ?? (answer as any).selected_option);
    return (answer.score ?? 0) > 0;
  }).length;

  // Manager can edit only if they are the assigned manager and status is draft
  const canEdit =
    selected?.status === "draft" &&
    (String(selected?.managerId) === String(currentUser?.id) || isAdmin);

  const incompleteRequired = allIndicators.filter((indicator) => {
    if (indicator.isRequired === false) return false;
    const answer = selected?.answers?.find(
      (candidate) => candidate.indicatorId === indicator.id,
    );
    const questionType = indicator.questionType ?? "SCALE";
    if (questionType === "TEXT") return !answer?.textValue?.trim();
    if (questionType === "CHOICE") return !answer?.selectedOption?.trim();
    return !answer?.score || answer.score <= 0;
  });
  const requiredTotal = allIndicators.filter(
    (indicator) => indicator.isRequired !== false,
  ).length;
  const requiredCompleted = requiredTotal - incompleteRequired.length;
  const canSubmit = canEdit;

  // M5 AC: Only the staff member WHO IS THE SUBJECT can acknowledge.
  // Uses String() comparison to safely compare UUID strings.
  // Status must be "submitted" (not "pending" — that was the old naming).
  const canAcknowledge =
    selected?.status === "submitted" &&
    String(selected?.staffId) === String(currentUser?.id);

  // Only managers/admins can create
  const canCreate = isAdmin || isManager;

  // M5 AC: Manager/admin can see acknowledgement status
  const showAcknowledgementInfo =
    (isAdmin || isManager || isDirector) &&
    selected?.status === "acknowledged" &&
    selected?.acknowledgedAt;

  // ── Render ─────────────────────────────────────────────────────────────────

  if (sessionLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Header />

      <main className="container mx-auto px-6 py-8 max-w-6xl">
        {/* Page Header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-semibold text-foreground tracking-tight">
              Observations
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              {isAdmin
                ? "Manage all observations — create and assign to managers"
                : isDirector
                  ? "Monitor all completed observations"
                  : isManager
                    ? "Create observations for staff and fill in the observation form"
                    : "View and acknowledge your observation results"}
            </p>
            {/* M5 AC: Staff notice — cannot edit scores */}
            {isStaff && !isManager && !isAdmin && (
              <div className="flex items-center gap-2 mt-2 text-xs text-muted-foreground bg-muted/40 border border-border/40 rounded-lg px-3 py-2 w-fit">
                <Lock className="w-3.5 h-3.5 flex-shrink-0" />
                Observations are filled by your manager. You can view results
                and acknowledge once submitted.
              </div>
            )}
            <div className="flex gap-1 mt-2">
              {roles.map((r) => (
                <Badge
                  key={r}
                  variant="secondary"
                  className="text-xs capitalize"
                >
                  {r}
                </Badge>
              ))}
            </div>
          </div>

          {canCreate && (
            <Button onClick={() => setShowForm(!showForm)} className="gap-2">
              {showForm ? (
                <X className="w-4 h-4" />
              ) : (
                <Plus className="w-4 h-4" />
              )}
              {showForm ? "Close" : "New Observation"}
            </Button>
          )}
        </div>

        {/* Alert */}
        {alert && (
          <Alert
            variant={alert.type === "error" ? "destructive" : "default"}
            className="mb-4"
          >
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{alert.message}</AlertDescription>
          </Alert>
        )}

        {/* ── Create Observation Form (Manager / Admin only) ──────────────── */}
        {showForm && canCreate && (
          <Card className="mb-6">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm flex items-center gap-2">
                <Shield className="w-4 h-4 text-muted-foreground" />
                New Observation
                <span className="text-xs text-muted-foreground font-normal">
                  {isAdmin ? "(Admin)" : "(Manager)"}
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div
                className={`grid gap-4 ${isAdmin ? "grid-cols-1 md:grid-cols-3" : "grid-cols-1 md:grid-cols-2"}`}
              >
                {/* Select Staff */}
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                    Staff to observe <span className="text-destructive">*</span>
                  </label>
                  <Select
                    value={form.staffId}
                    onValueChange={(val) =>
                      setForm((prev) => ({
                        ...prev,
                        staffId: val,
                        rubricId: "",
                        workflowId: "",
                      }))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select staff..." />
                    </SelectTrigger>
                    <SelectContent>
                      {staffList.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.profile?.fullName || s.email}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Select Rubric / Workflow — filtered by staff's role */}
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                    Observation form <span className="text-destructive">*</span>
                    {form.staffId && rubricList.length === 0 && (
                      <span className="text-amber-600 font-normal ml-1">
                        — no forms assigned to this staff&apos;s role
                      </span>
                    )}
                  </label>
                  <Select
                    value={form.rubricId}
                    onValueChange={handleRubricChange}
                    disabled={!form.staffId}
                  >
                    <SelectTrigger>
                      <SelectValue
                        placeholder={
                          form.staffId ? "Select form..." : "Select staff first"
                        }
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {rubricList.map((r) => (
                        <SelectItem key={r.id} value={r.id}>
                          {r.name}
                          {r.workflowName && (
                            <span className="text-muted-foreground text-xs ml-1">
                              ({r.workflowName})
                            </span>
                          )}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Admin only: assign to a specific manager */}
                {isAdmin && (
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                      Assign to Manager
                      <span className="text-muted-foreground font-normal ml-1">
                        (optional)
                      </span>
                    </label>
                    <Select
                      value={form.managerId}
                      onValueChange={(val) =>
                        setForm((prev) => ({ ...prev, managerId: val }))
                      }
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Default (myself)" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="self">Default (myself)</SelectItem>
                        {managerList.map((m) => (
                          <SelectItem key={m.id} value={m.id}>
                            {m.profile?.fullName || m.email}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 mt-4">
                <Button variant="ghost" onClick={() => setShowForm(false)}>
                  Cancel
                </Button>
                <Button
                  onClick={createObservation}
                  disabled={creating || !form.staffId || !form.rubricId}
                  className="gap-2"
                >
                  {creating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Create &amp; Notify Staff
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* ── Main Grid ─────────────────────────────────────────────────────── */}
        <div className="grid grid-cols-5 gap-6">
          {/* Left: Observation List */}
          <div className="col-span-2">
            <Card className="overflow-hidden">
              <div className="px-4 py-3 border-b border-border/50">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  {observations.length} Observation
                  {observations.length !== 1 ? "s" : ""}
                </p>
              </div>

              {loading ? (
                <div className="flex items-center justify-center py-16">
                  <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
                </div>
              ) : observations.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
                  <ClipboardList className="w-10 h-10 text-muted-foreground/30 mb-3" />
                  <p className="text-sm font-medium text-muted-foreground">
                    No observations yet
                  </p>
                  {canCreate && (
                    <p className="text-xs text-muted-foreground/70 mt-1">
                      Click &quot;New Observation&quot; to get started
                    </p>
                  )}
                  {!canCreate && (
                    <p className="text-xs text-muted-foreground/70 mt-1">
                      Your manager will create observations for you
                    </p>
                  )}
                </div>
              ) : (
                <div className="divide-y divide-border/50">
                  {observations.map((obs) => (
                    <button
                      key={obs.id}
                      onClick={() => loadDetail(obs.id)}
                      className={`w-full text-left px-4 py-3.5 hover:bg-muted/30 transition-colors flex items-center justify-between group ${
                        selected?.id === obs.id
                          ? "bg-muted/50 border-l-2 border-l-primary"
                          : "border-l-2 border-l-transparent"
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <User className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
                          <p className="text-sm font-medium text-foreground truncate">
                            {fullName(obs.staff)}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <StatusBadge status={obs.status} />
                          {obs.rubric?.name && (
                            <span className="text-xs text-muted-foreground truncate max-w-[120px]">
                              {obs.rubric.name}
                            </span>
                          )}
                          {(obs.unit?.name ||
                            obs.staff?.profile?.department?.name) && (
                            <span className="text-xs text-muted-foreground truncate max-w-[120px]">
                              Unit:{" "}
                              {obs.unit?.name ??
                                obs.staff?.profile?.department?.name}
                            </span>
                          )}
                        </div>
                        {/* M5 AC: Show acknowledgedAt in list for manager/admin */}
                        {obs.acknowledgedAt &&
                          (isAdmin || isManager || isDirector) && (
                            <p className="text-xs text-emerald-600 mt-1 flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" />
                              Ack {formatDate(obs.acknowledgedAt)}
                            </p>
                          )}
                      </div>
                      <ChevronRight className="w-4 h-4 text-muted-foreground/30 group-hover:text-muted-foreground flex-shrink-0 ml-2" />
                    </button>
                  ))}
                </div>
              )}
            </Card>
          </div>

          {/* Right: Observation Detail */}
          <div className="col-span-3">
            {!selected ? (
              <Card className="flex flex-col items-center justify-center py-24 text-center">
                <BookOpen className="w-12 h-12 text-muted-foreground/20 mb-3" />
                <p className="text-sm font-medium text-muted-foreground">
                  Select an observation from the list
                </p>
                <p className="text-xs text-muted-foreground/70 mt-1">
                  Details will appear here
                </p>
              </Card>
            ) : loadingDetail ? (
              <Card className="flex items-center justify-center py-24">
                <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
              </Card>
            ) : (
              <Card className="overflow-hidden">
                {/* Detail Header */}
                <div className="px-6 py-4 border-b border-border/50">
                  <div className="flex items-center justify-between mb-2">
                    <h2 className="text-base font-semibold text-foreground">
                      {selected.rubric?.name ?? "Observation Detail"}
                    </h2>
                    <StatusBadge status={selected.status} />
                  </div>
                  <div className="flex items-center gap-4 text-xs text-muted-foreground flex-wrap">
                    <span className="flex items-center gap-1">
                      <User className="w-3 h-3" />
                      Staff:{" "}
                      <strong className="text-foreground ml-1">
                        {fullName(selected.staff)}
                      </strong>
                    </span>
                    <span>
                      Manager:{" "}
                      <strong className="text-foreground">
                        {fullName(selected.manager)}
                      </strong>
                    </span>
                    {(selected.unit?.name ||
                      selected.staff?.profile?.department?.name) && (
                      <span>
                        Unit:{" "}
                        <strong className="text-foreground">
                          {selected.unit?.name ??
                            selected.staff?.profile?.department?.name}
                        </strong>
                      </span>
                    )}
                    {selected.submittedAt && (
                      <span>Submitted: {formatDate(selected.submittedAt)}</span>
                    )}
                    {selected.acknowledgedAt && (
                      <span className="text-emerald-600 font-medium">
                        ✓ Acknowledged: {formatDate(selected.acknowledgedAt)}
                      </span>
                    )}
                  </div>

                  {/* M5 AC: Manager/admin acknowledgement status banner */}
                  {showAcknowledgementInfo && (
                    <div className="mt-2 text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" />
                      Staff <strong>{fullName(selected.staff)}</strong> has
                      acknowledged this observation on{" "}
                      {formatDate(selected.acknowledgedAt)}. This observation is
                      now complete.
                    </div>
                  )}

                  {/* Role-based context hints */}
                  {canEdit && (
                    <div className="mt-2 text-xs text-blue-600 bg-blue-50 border border-blue-100 rounded-lg px-3 py-1.5 flex items-center gap-1.5">
                      <Shield className="w-3.5 h-3.5 flex-shrink-0" />
                      You are filling this observation form as manager. Staff
                      will acknowledge after you submit.
                    </div>
                  )}
                  {/* M5 AC: Staff sees pending acknowledgement notice */}
                  {!canEdit &&
                    selected.status === "submitted" &&
                    canAcknowledge && (
                      <div className="mt-2 text-xs text-amber-600 bg-amber-50 border border-amber-100 rounded-lg px-3 py-1.5 flex items-center gap-1.5">
                        <Eye className="w-3.5 h-3.5 flex-shrink-0" />
                        Your manager has submitted this observation. Please
                        review the results below and acknowledge.
                      </div>
                    )}
                  {/* M5 AC: Staff already acknowledged */}
                  {!canEdit && selected.status === "acknowledged" && (
                    <div className="mt-2 text-xs text-emerald-600 bg-emerald-50 border border-emerald-100 rounded-lg px-3 py-1.5 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" />
                      You have acknowledged this observation on{" "}
                      {formatDate(selected.acknowledgedAt)}.
                    </div>
                  )}
                </div>

                {/* Progress bar (manager view only, draft status only) */}
                {canEdit && allIndicators.length > 0 && (
                  <div className="px-6 py-3 bg-muted/30 border-b border-border/50">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-xs text-muted-foreground">
                        Completion progress
                      </span>
                      <span className="text-xs font-medium text-foreground">
                        {filledCount} / {allIndicators.length} indicators
                      </span>
                    </div>
                    <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                      <div
                        className="h-full bg-primary rounded-full transition-all duration-500"
                        style={{
                          width: `${allIndicators.length > 0 ? (filledCount / allIndicators.length) * 100 : 0}%`,
                        }}
                      />
                    </div>
                  </div>
                )}

                {/* Sections & Indicators */}
                <div className="px-6 py-4 max-h-[50vh] overflow-y-auto">
                  {!selected.rubric?.sections ||
                  selected.rubric.sections.length === 0 ? (
                    <div className="text-center py-10">
                      <FileText className="w-10 h-10 text-muted-foreground/30 mx-auto mb-3" />
                      <p className="text-sm text-destructive font-medium">
                        This rubric has no sections or indicators
                      </p>
                      <p className="text-xs text-muted-foreground mt-1">
                        Add sections &amp; indicators to this rubric in the
                        Rubrics menu
                      </p>
                    </div>
                  ) : (
                    selected.rubric.sections.map((section) => (
                      <div key={section.id} className="mb-6">
                        <div className="flex items-center gap-2 mb-3 pb-1 border-b border-border/50">
                          <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                            {section.name}
                          </h3>
                          {section.weight && (
                            <span className="text-xs text-muted-foreground">
                              weight {section.weight}%
                            </span>
                          )}
                        </div>

                        {section.indicators.length === 0 ? (
                          <p className="text-xs text-muted-foreground italic px-1">
                            No indicators in this section
                          </p>
                        ) : (
                          section.indicators.map((indicator) => {
                            const answer = selected.answers?.find(
                              (a) =>
                                (a.indicatorId ?? (a as any).indicator_id) ===
                                indicator.id,
                            );

                            // M5 AC: Staff ALWAYS sees read-only — never editable
                            if (!canEdit) {
                              return (
                                <AnswerReadOnly
                                  key={indicator.id}
                                  indicator={indicator}
                                  answer={answer}
                                />
                              );
                            }

                            // Manager fills the form
                            return (
                              <AnswerInput
                                key={indicator.id}
                                indicator={indicator}
                                answer={answer}
                                disabled={false}
                                onSave={saveAnswer}
                              />
                            );
                          })
                        )}
                      </div>
                    ))
                  )}
                </div>

                {/* M5 AC: Audit Trail — visible to manager/admin/director */}
                {selected.activity && selected.activity.length > 0 && (
                  <div className="px-6 py-4 border-t border-border/50 bg-muted/20">
                    <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3 flex items-center gap-2">
                      <History className="w-3.5 h-3.5" />
                      Audit Trail
                    </h4>
                    <div className="space-y-2">
                      {selected.activity.map((entry) => (
                        <div
                          key={entry.id}
                          className="flex items-center gap-2 text-xs text-muted-foreground flex-wrap"
                        >
                          <span className="font-medium text-foreground">
                            {entry.updatedBy?.profile?.fullName ||
                              entry.updatedBy?.email ||
                              "—"}
                          </span>
                          <span>changed from</span>
                          <StatusBadge status={entry.statusFrom} />
                          <span>to</span>
                          <StatusBadge status={entry.statusTo} />
                          <span className="ml-auto text-muted-foreground/70">
                            {formatDate(entry.createdAt)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Action Footer */}
                {(canSubmit || canAcknowledge) && (
                  <div className="px-6 py-4 border-t border-border/50 bg-muted/20">
                    {/* Manager submits */}
                    {canSubmit && (
                      <div className="flex items-center justify-between gap-4">
                        <p className="text-xs text-muted-foreground">
                          {filledCount < allIndicators.length
                            ? `${allIndicators.length - filledCount} indicator(s) remaining`
                            : "✓ All indicators completed"}
                        </p>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button
                              disabled={actionLoading}
                              className="gap-2 flex-shrink-0"
                            >
                              {actionLoading ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <Send className="w-4 h-4" />
                              )}
                              Review & Submit
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>
                                Submit this observation to staff?
                              </AlertDialogTitle>
                              <AlertDialogDescription>
                                Responses will be locked and the staff member will
                                be notified to review and acknowledge the report.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <div className="space-y-3 rounded-lg border border-border/60 bg-muted/30 p-4 text-sm">
                              <p className="font-medium">
                                Required responses: {requiredCompleted}/{requiredTotal}
                              </p>
                              {incompleteRequired.length > 0 ? (
                                <div>
                                  <p className="text-destructive">
                                    Complete these required indicators before submitting:
                                  </p>
                                  <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
                                    {incompleteRequired.slice(0, 8).map((indicator) => (
                                      <li key={indicator.id}>{indicator.name}</li>
                                    ))}
                                  </ul>
                                  {incompleteRequired.length > 8 && (
                                    <p className="mt-2 text-xs text-muted-foreground">
                                      And {incompleteRequired.length - 8} more.
                                    </p>
                                  )}
                                </div>
                              ) : (
                                <p className="text-emerald-600">
                                  All required indicators are complete.
                                </p>
                              )}
                            </div>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Continue editing</AlertDialogCancel>
                              <AlertDialogAction
                                onClick={handleSubmit}
                                disabled={
                                  actionLoading || incompleteRequired.length > 0
                                }
                              >
                                Submit to Staff
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    )}

                    {/* M5 AC: Staff acknowledges — only subject staff can do this */}
                    {canAcknowledge && (
                      <div className="flex items-center justify-between gap-4">
                        <div>
                          <p className="text-sm font-medium text-foreground">
                            Have you reviewed the observation results?
                          </p>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            Click Acknowledge to confirm you have read this
                            result. This action cannot be undone.
                          </p>
                        </div>
                        <Button
                          onClick={handleAcknowledge}
                          disabled={actionLoading}
                          className="gap-2 flex-shrink-0 bg-emerald-600 hover:bg-emerald-700"
                        >
                          {actionLoading ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-4 h-4" />
                          )}
                          Acknowledge
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </Card>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
