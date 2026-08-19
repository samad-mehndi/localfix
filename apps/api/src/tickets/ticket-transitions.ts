import type { EventType, OrgRole, Ticket, TicketStatus } from "@prisma/client";
import type { AuthenticatedUser } from "../common/types/authenticated-user";

export interface TransitionContext {
  user: AuthenticatedUser;
  orgRole: OrgRole | undefined;
  ticket: Pick<Ticket, "assignedTo">;
}

type TransitionCheck = (ctx: TransitionContext) => boolean;

export interface TransitionRule {
  to: TicketStatus;
  eventType: EventType;
  check: TransitionCheck;
}

function isAdmin(user: AuthenticatedUser): boolean {
  return user.platformRole === "admin";
}

function isAssignedTechnician(ctx: TransitionContext): boolean {
  return ctx.user.platformRole === "technician" && ctx.ticket.assignedTo === ctx.user.userId;
}

function isOwner(orgRole: OrgRole | undefined): boolean {
  return orgRole === "owner";
}

// Starting work or declaring it done is the technician's call (or admin,
// as a platform-level override) -- never the org's own owner/employees.
const canDoTechnicalWork: TransitionCheck = (ctx) => isAdmin(ctx.user) || isAssignedTechnician(ctx);

// Approving/rejecting must come from someone OTHER than whoever did the
// work: the org owner, or admin as an override. The point of an approval
// gate is an independent sign-off -- a technician (even the assignee)
// cannot self-approve, and employees don't have that authority.
const canDecideApproval: TransitionCheck = (ctx) => isAdmin(ctx.user) || isOwner(ctx.orgRole);

// Legal edges only. Anything not listed here (including every edge out of
// `closed`, which is terminal in v1) is rejected as an illegal transition
// regardless of role -- see TicketsService.transitionStatus.
export const TICKET_TRANSITIONS: Partial<Record<TicketStatus, TransitionRule[]>> = {
  open: [{ to: "in_progress", eventType: "status_changed", check: canDoTechnicalWork }],
  in_progress: [{ to: "awaiting_approval", eventType: "status_changed", check: canDoTechnicalWork }],
  awaiting_approval: [
    // The one edge with a dedicated event type: the schema's `approved`
    // enum value exists precisely for this transition.
    { to: "closed", eventType: "approved", check: canDecideApproval },
    // Rejection: send the ticket back for more work.
    { to: "in_progress", eventType: "status_changed", check: canDecideApproval },
  ],
  closed: [],
};

export function findTransitionRule(from: TicketStatus, to: TicketStatus): TransitionRule | undefined {
  return TICKET_TRANSITIONS[from]?.find((rule) => rule.to === to);
}
