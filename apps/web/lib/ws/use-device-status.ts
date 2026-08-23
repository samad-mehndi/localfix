"use client";

import { useEffect } from "react";
import { WS_DEVICE_STATUS } from "@localfix/shared";
import { useSocket } from "./socket-context";
import type { DeviceStatusChangedEvent } from "./types";

// Caller should pass a useCallback-stable handler -- otherwise this
// re-subscribes every render (harmless, just wasteful).
export function useDeviceStatusUpdates(onUpdate: (event: DeviceStatusChangedEvent) => void): void {
  const socket = useSocket();

  useEffect(() => {
    if (!socket) return;
    socket.on(WS_DEVICE_STATUS, onUpdate);
    return () => {
      socket.off(WS_DEVICE_STATUS, onUpdate);
    };
  }, [socket, onUpdate]);
}
