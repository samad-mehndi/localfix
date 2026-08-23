"use client";

import { useEffect } from "react";
import { WS_TICKET_UPDATED } from "@localfix/shared";
import { useSocket } from "./socket-context";
import type { TicketUpdatedEvent } from "./types";

export function useTicketUpdates(onUpdate: (event: TicketUpdatedEvent) => void): void {
  const socket = useSocket();

  useEffect(() => {
    if (!socket) return;
    socket.on(WS_TICKET_UPDATED, onUpdate);
    return () => {
      socket.off(WS_TICKET_UPDATED, onUpdate);
    };
  }, [socket, onUpdate]);
}
