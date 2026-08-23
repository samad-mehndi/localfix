"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { io, type Socket } from "socket.io-client";
import { API_BASE_URL } from "../api/config";
import { useAuth } from "../auth/auth-context";
import { getAccessToken } from "../auth/token-store";

const SocketContext = createContext<Socket | null>(null);

export function SocketProvider({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const [socket, setSocket] = useState<Socket | null>(null);
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    if (status !== "authenticated") {
      socketRef.current?.close();
      socketRef.current = null;
      setSocket(null);
      return;
    }

    // `auth` as a callback (not a plain object) re-reads the token store
    // on every (re)connect attempt -- the access token rotates every 15
    // minutes, so a long-lived socket that only ever sent the token it was
    // created with would start failing handshake auth after the first
    // rotation.
    const instance = io(API_BASE_URL, {
      auth: (cb) => cb({ token: getAccessToken() }),
      autoConnect: true,
    });
    socketRef.current = instance;
    setSocket(instance);

    return () => {
      instance.close();
      socketRef.current = null;
    };
  }, [status]);

  return <SocketContext.Provider value={socket}>{children}</SocketContext.Provider>;
}

// null while unauthenticated or still connecting -- callers subscribe in
// an effect keyed on this value, so a socket showing up later attaches
// listeners just fine.
export function useSocket(): Socket | null {
  return useContext(SocketContext);
}
