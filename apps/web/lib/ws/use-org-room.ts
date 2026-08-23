"use client";

import { useEffect } from "react";
import { WS_JOIN_ORG, WS_LEAVE_ORG } from "@localfix/shared";
import { useSocket } from "./socket-context";

// Asks the server to join org:{orgId} -- the server re-verifies
// membership against org_memberships before honoring it (see
// RealtimeGateway.handleJoinOrg), so this is a request, not a guarantee.
// orgId may be undefined while the current org is still resolving.
export function useOrgRoom(orgId: string | undefined): void {
  const socket = useSocket();

  useEffect(() => {
    if (!socket || !orgId) return;

    const join = () => socket.emit(WS_JOIN_ORG, { orgId });
    join();
    // A reconnect (e.g. after the access token rotated) starts with no
    // rooms joined -- re-request on every reconnect, not just the first.
    socket.on("connect", join);

    return () => {
      socket.off("connect", join);
      socket.emit(WS_LEAVE_ORG, { orgId });
    };
  }, [socket, orgId]);
}
