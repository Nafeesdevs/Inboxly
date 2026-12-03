import type { DraftState } from "@inboxly/shared";

/**
 * Draft state machine. Every transition is validated; illegal jumps
 * (e.g. DRAFTING → SENT, which would skip the firewall and approval) throw.
 */
const TRANSITIONS: Record<DraftState, DraftState[]> = {
  DRAFTING: ["NEEDS_CLARIFICATION", "READY_FOR_REVIEW", "FAILED"],
  NEEDS_CLARIFICATION: ["DRAFTING", "CANCELLED"],
  READY_FOR_REVIEW: ["APPROVED", "DRAFTING", "CANCELLED", "READY_FOR_REVIEW"],
  APPROVED: ["QUEUED", "READY_FOR_REVIEW"],
  QUEUED: ["SENT", "CANCELLED", "FAILED", "RETRYING", "READY_FOR_REVIEW"],
  RETRYING: ["SENT", "FAILED", "DEAD", "RETRYING", "CANCELLED"],
  FAILED: ["RETRYING", "DEAD", "READY_FOR_REVIEW", "CANCELLED"],
  SENT: [],
  CANCELLED: ["READY_FOR_REVIEW"],
  DEAD: ["READY_FOR_REVIEW"],
};

export class IllegalTransitionError extends Error {
  constructor(
    readonly from: DraftState,
    readonly to: DraftState,
  ) {
    super(`Illegal draft transition ${from} → ${to}`);
    this.name = "IllegalTransitionError";
  }
}

export function canTransition(from: DraftState, to: DraftState): boolean {
  return TRANSITIONS[from].includes(to);
}

export function assertTransition(from: DraftState, to: DraftState): void {
  if (!canTransition(from, to)) throw new IllegalTransitionError(from, to);
}

export const EDITABLE_STATES: DraftState[] = ["READY_FOR_REVIEW", "NEEDS_CLARIFICATION", "CANCELLED", "FAILED", "DEAD"];
