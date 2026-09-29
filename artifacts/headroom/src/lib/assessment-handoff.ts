import type { ScoringResult } from "@/lib/scoring";

export const PENDING_COMPLETION_KEY = "headroom_pending_completion";

export interface AssessmentHandoff {
  role: string;
  archetype_id: string;
  archetype_name: string;
  email: string;
  name: string;
  result_data: ScoringResult;
}

export function saveAssessmentHandoff(handoff: AssessmentHandoff) {
  try {
    sessionStorage.setItem(PENDING_COMPLETION_KEY, JSON.stringify(handoff));
  } catch {
    // Storage can be unavailable in private browsing; the API write still runs.
  }
}

export function readAssessmentHandoff(): AssessmentHandoff | null {
  try {
    const raw = sessionStorage.getItem(PENDING_COMPLETION_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<AssessmentHandoff>;
    if (
      typeof value.role !== "string" ||
      typeof value.archetype_id !== "string" ||
      typeof value.archetype_name !== "string" ||
      typeof value.email !== "string" ||
      !value.result_data ||
      typeof value.result_data !== "object"
    ) {
      return null;
    }
    return value as AssessmentHandoff;
  } catch {
    return null;
  }
}

export function clearAssessmentHandoff() {
  try {
    sessionStorage.removeItem(PENDING_COMPLETION_KEY);
  } catch {
    // Storage can be unavailable in private browsing.
  }
}