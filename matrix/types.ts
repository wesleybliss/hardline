export type PresenceState = "online" | "unavailable" | "offline";

export type ConnectionStatus =
  | "disconnected"
  | "connecting"
  | "syncing"
  | "online"
  | "reconnecting"
  | "offline";

export type MatrixCredentials = {
  homeserver: string;
  userId: string;
  accessToken: string;
  deviceId?: string;
};

export type UserProfile = {
  id: string;
  displayName: string;
  avatarUrl?: string;
  presence: PresenceState;
  statusMsg?: string;
  lastActiveAgo?: number;
  currentlyActive?: boolean;
};

export type MessageAttachment = {
  kind: "image" | "file" | "video" | "audio";
  mxcUrl?: string;
  thumbMxcUrl?: string;
  /** Direct data: or http(s): URL for local/demo/staged previews. */
  directUrl?: string;
  filename: string;
  mimetype: string;
  size?: number;
  width?: number;
  height?: number;
};

export type Reaction = {
  key: string;
  senders: string[];
  mine: boolean;
  /** Our own reaction event_id, so clicking again can redact it. */
  myEventId?: string;
};

export type ReadReceipt = {
  userId: string;
  ts: number;
};

export type MessageStatus = "sending" | "sent" | "failed";

export type ChatMessage = {
  id: string;
  roomId: string;
  sender: string;
  ts: number;
  body: string;
  formattedBody?: string;
  msgtype: string;
  attachment?: MessageAttachment;
  reactions: Reaction[];
  edited?: boolean;
  redacted?: boolean;
  replyToId?: string;
  status: MessageStatus;
  txnId?: string;
  encryptedPlaceholder?: boolean;
};

export type RoomMember = {
  userId: string;
  displayName?: string;
  avatarUrl?: string;
  membership: string;
};

export type Room = {
  id: string;
  name: string;
  canonicalAlias: string;
  topic: string;
  avatarUrl?: string;
  isDirect: boolean;
  dmUserId?: string;
  isSpace: boolean;
  spaceChildren: string[];
  isEncrypted: boolean;
  memberCount: number;
  membership: "join" | "invite";
  inviter?: string;
  members: Record<string, RoomMember>;
  heroes: string[];
  messages: ChatMessage[];
  prevBatch: string | null;
  hasMore: boolean;
  unreadCount: number;
  highlightCount: number;
  typingUserIds: string[];
  /** Receipts keyed by eventId */
  receipts: Record<string, ReadReceipt[]>;
  /** Latest read eventId per userId */
  userLastRead: Record<string, string>;
  lastActivityTs: number;
  lastPreview: string;
  lastSender: string;
};

export type SearchHit = {
  eventId: string;
  roomId: string;
  roomName: string;
  sender: string;
  ts: number;
  body: string;
  source: "local" | "server";
};

export type FilterTab = "all" | "dms" | "rooms" | "unread";

export function shortUserId(userId: string): string {
  if (!userId) return "Unknown";
  if (userId.startsWith("@")) {
    const colon = userId.indexOf(":");
    return colon > 1 ? userId.slice(1, colon) : userId.slice(1);
  }
  return userId;
}

export function userDisplayName(
  userId: string,
  users: Record<string, UserProfile>,
  room?: Room | null,
): string {
  const fromRoom = room?.members[userId]?.displayName;
  if (fromRoom && fromRoom.trim()) return fromRoom.trim();
  const fromGlobal = users[userId]?.displayName;
  if (fromGlobal && fromGlobal.trim()) return fromGlobal.trim();
  return shortUserId(userId);
}

export function roomDisplayName(
  room: Room,
  users: Record<string, UserProfile>,
  selfId: string,
): string {
  if (room.name && room.name.trim()) return room.name.trim();
  if (room.canonicalAlias && room.canonicalAlias.trim()) return room.canonicalAlias.trim();
  if (room.dmUserId) return userDisplayName(room.dmUserId, users, room);
  const heroIds = room.heroes.filter((id) => id !== selfId);
  if (heroIds.length > 0) {
    const names = heroIds.map((id) => userDisplayName(id, users, room));
    if (names.length === 1) return names[0]!;
    if (names.length === 2) return `${names[0]} and ${names[1]}`;
    return `${names[0]} and ${names.length - 1} others`;
  }
  const otherMembers = Object.keys(room.members).filter(
    (id) => id !== selfId && room.members[id]?.membership === "join",
  );
  if (otherMembers.length === 1) {
    return userDisplayName(otherMembers[0]!, users, room);
  }
  if (otherMembers.length > 1) {
    return `${userDisplayName(otherMembers[0]!, users, room)} +${otherMembers.length - 1}`;
  }
  return room.id;
}

export function initialsFor(name: string): string {
  const clean = name.replace(/^[@#!]+/, "").trim();
  if (!clean) return "?";
  const parts = clean.split(/[\s\-_.:]+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0]![0]! + parts[1]![0]!).toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

export function formatClock(ts: number): string {
  if (!ts || !Number.isFinite(ts)) return "";
  const d = new Date(ts);
  let h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, "0");
  const ampm = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${h}:${m} ${ampm}`;
}

export function formatSidebarTime(ts: number, now = Date.now()): string {
  if (!ts || !Number.isFinite(ts)) return "";
  const d = new Date(ts);
  const n = new Date(now);
  const sameDay =
    d.getFullYear() === n.getFullYear() &&
    d.getMonth() === n.getMonth() &&
    d.getDate() === n.getDate();
  if (sameDay) return formatClock(ts);

  const yesterday = new Date(n);
  yesterday.setDate(n.getDate() - 1);
  const isYesterday =
    d.getFullYear() === yesterday.getFullYear() &&
    d.getMonth() === yesterday.getMonth() &&
    d.getDate() === yesterday.getDate();
  if (isYesterday) return "Yesterday";

  const months = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];
  return `${months[d.getMonth()]} ${d.getDate()}`;
}

export function dayKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

export function formatDateDivider(ts: number, now = Date.now()): string {
  const d = new Date(ts);
  const n = new Date(now);
  if (dayKey(ts) === dayKey(now)) return "Today";
  const yesterday = new Date(n);
  yesterday.setDate(n.getDate() - 1);
  if (dayKey(ts) === dayKey(yesterday.getTime())) return "Yesterday";
  const months = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ];
  const sameYear = d.getFullYear() === n.getFullYear();
  return sameYear
    ? `${months[d.getMonth()]} ${d.getDate()}`
    : `${months[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
