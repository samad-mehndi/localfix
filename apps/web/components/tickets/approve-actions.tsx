"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

// Only rendered when the caller is the org owner (or admin) and the
// ticket is awaiting_approval -- mirrors ticket-transitions.ts's
// canDecideApproval, but this is cosmetic; the API is the real
// enforcement (a non-owner hitting the endpoint directly still 403s).
export function ApproveActions({
  onApprove,
  onReject,
}: {
  onApprove: () => Promise<void>;
  onReject: () => Promise<void>;
}) {
  const [pending, setPending] = useState<"approve" | "reject" | null>(null);

  async function handle(action: "approve" | "reject", fn: () => Promise<void>) {
    setPending(action);
    try {
      await fn();
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="flex items-center gap-2 rounded-lg border bg-muted/30 p-3">
      <p className="flex-1 text-sm text-muted-foreground">This ticket is awaiting your approval.</p>
      <Button variant="outline" size="sm" disabled={pending !== null} onClick={() => handle("reject", onReject)}>
        {pending === "reject" ? "Rejecting..." : "Reject"}
      </Button>
      <Button size="sm" disabled={pending !== null} onClick={() => handle("approve", onApprove)}>
        {pending === "approve" ? "Approving..." : "Approve"}
      </Button>
    </div>
  );
}
