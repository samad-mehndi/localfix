// Room names and event names shared between the API's socket.io gateway
// and the web client, so a typo in one side shows up as a type error
// instead of a silently-dead subscription.

export function orgRoom(orgId: string): string {
  return `org:${orgId}`;
}

export function techRoom(userId: string): string {
  return `tech:${userId}`;
}

export const OPS_ROOM = "ops";

// Client -> server
export const WS_JOIN_ORG = "join-org";
export const WS_LEAVE_ORG = "leave-org";

// Server -> client
export const WS_DEVICE_STATUS = "device:status";
export const WS_TICKET_UPDATED = "ticket:updated";
