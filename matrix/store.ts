import { signal } from "nsh";
import type {
  JoinedRoomSync,
  MatrixEvent,
  SyncResponse,
} from "./client";
import {
  roomDisplayName,
  shortUserId,
  type ChatMessage,
  type ConnectionStatus,
  type MessageAttachment,
  type PresenceState,
  type ReadReceipt,
  type Room,
  type SearchHit,
  type UserProfile,
} from "./types";

export type AppState = {
  selfId: string;
  homeserver: string;
  isDemo: boolean;
  connection: ConnectionStatus;
  statusDetail: string;
  selfPresence: PresenceState;
  selfStatusMsg: string;
  rooms: Record<string, Room>;
  users: Record<string, UserProfile>;
  directMap: Record<string, string>; // roomId -> peer userId
  selectedRoomId: string | null;
  activeSpaceId: string | null; // null = All Chats
  toast: string | null;
};

function createEmptyRoom(id: string, membership: "join" | "invite" = "join"): Room {
  return {
    id,
    name: "",
    canonicalAlias: "",
    topic: "",
    isDirect: false,
    isSpace: false,
    spaceChildren: [],
    isEncrypted: false,
    memberCount: 0,
    membership,
    members: {},
    heroes: [],
    messages: [],
    prevBatch: null,
    hasMore: true,
    unreadCount: 0,
    highlightCount: 0,
    typingUserIds: [],
    receipts: {},
    userLastRead: {},
    lastActivityTs: 0,
    lastPreview: "",
    lastSender: "",
  };
}

function emptyState(): AppState {
  return {
    selfId: "",
    homeserver: "",
    isDemo: false,
    connection: "disconnected",
    statusDetail: "",
    selfPresence: "online",
    selfStatusMsg: "",
    rooms: {},
    users: {},
    directMap: {},
    selectedRoomId: null,
    activeSpaceId: null,
    toast: null,
  };
}

function parseAttachment(msgtype: string, content: Record<string, unknown>): MessageAttachment | undefined {
  const url = typeof content.url === "string" ? content.url : undefined;
  const fileObj = content.file as Record<string, unknown> | undefined;
  const encUrl = typeof fileObj?.url === "string" ? fileObj.url : undefined;
  const mxcUrl = url || encUrl;
  if (!mxcUrl) return undefined;

  const info = (content.info ?? {}) as Record<string, unknown>;
  const thumbUrl = typeof info.thumbnail_url === "string" ? info.thumbnail_url : undefined;
  const mimetype =
    typeof info.mimetype === "string" ? info.mimetype : "application/octet-stream";
  const filename =
    (typeof content.filename === "string" && content.filename) ||
    (typeof content.body === "string" && content.body) ||
    "attachment";
  const size = typeof info.size === "number" ? info.size : undefined;
  const width = typeof info.w === "number" ? info.w : undefined;
  const height = typeof info.h === "number" ? info.h : undefined;

  const kind: MessageAttachment["kind"] =
    msgtype === "m.image" || mimetype.startsWith("image/")
      ? "image"
      : msgtype === "m.video"
        ? "video"
        : msgtype === "m.audio"
          ? "audio"
          : "file";

  return {
    kind,
    mxcUrl,
    thumbMxcUrl: thumbUrl,
    filename,
    mimetype,
    size,
    width,
    height,
  };
}

function previewForMessage(m: ChatMessage): string {
  if (m.redacted) return "Message deleted";
  if (m.encryptedPlaceholder) return "Encrypted message";
  if (m.attachment) {
    if (m.attachment.kind === "image") {
      return m.body && m.body !== m.attachment.filename
        ? `Image: ${m.body}`
        : `Uploaded ${m.attachment.filename}`;
    }
    return `Uploaded ${m.attachment.filename}`;
  }
  return m.body.replace(/\s+/g, " ").trim();
}

export class MatrixStore {
  readonly state = signal<AppState>(emptyState());

  reset(): void {
    this.state.set(emptyState());
  }

  setSessionInfo(
    selfId: string,
    homeserver: string,
    connection: ConnectionStatus,
    isDemo = false,
  ): void {
    this.state.update((s) => {
      const users = { ...s.users };
      if (selfId && !users[selfId]) {
        users[selfId] = {
          id: selfId,
          displayName: shortUserId(selfId),
          presence: "online",
        };
      }
      return {
        ...s,
        selfId,
        homeserver,
        connection,
        isDemo,
        users,
      };
    });
  }

  setConnection(connection: ConnectionStatus, statusDetail = ""): void {
    this.state.update((s) => ({ ...s, connection, statusDetail }));
  }

  setSelfPresence(presence: PresenceState, statusMsg?: string): void {
    this.state.update((s) => {
      const users = { ...s.users };
      if (s.selfId) {
        const cur = users[s.selfId] ?? {
          id: s.selfId,
          displayName: shortUserId(s.selfId),
          presence,
        };
        users[s.selfId] = {
          ...cur,
          presence,
          statusMsg: statusMsg !== undefined ? statusMsg : cur.statusMsg,
        };
      }
      return {
        ...s,
        selfPresence: presence,
        selfStatusMsg: statusMsg !== undefined ? statusMsg : s.selfStatusMsg,
        users,
      };
    });
  }

  setSelfProfile(displayName?: string, avatarUrl?: string): void {
    this.state.update((s) => {
      if (!s.selfId) return s;
      const cur = s.users[s.selfId] ?? {
        id: s.selfId,
        displayName: shortUserId(s.selfId),
        presence: s.selfPresence,
      };
      return {
        ...s,
        users: {
          ...s.users,
          [s.selfId]: {
            ...cur,
            displayName: displayName?.trim() || cur.displayName,
            avatarUrl: avatarUrl ?? cur.avatarUrl,
          },
        },
      };
    });
  }

  selectRoom(roomId: string | null): void {
    this.state.update((s) => ({ ...s, selectedRoomId: roomId }));
  }

  selectSpace(spaceId: string | null): void {
    this.state.update((s) => ({ ...s, activeSpaceId: spaceId }));
  }

  toast(text: string): void {
    this.state.update((s) => ({ ...s, toast: text }));
  }

  clearToast(): void {
    this.state.update((s) => (s.toast ? { ...s, toast: null } : s));
  }

  clearRoomUnread(roomId: string): void {
    this.state.update((s) => {
      const room = s.rooms[roomId];
      if (!room || (room.unreadCount === 0 && room.highlightCount === 0)) return s;
      return {
        ...s,
        rooms: {
          ...s.rooms,
          [roomId]: { ...room, unreadCount: 0, highlightCount: 0 },
        },
      };
    });
  }

  addOptimisticMessage(roomId: string, msg: ChatMessage): void {
    this.state.update((s) => {
      const room = s.rooms[roomId];
      if (!room) return s;
      const nextMsgs = [...room.messages, msg];
      return {
        ...s,
        rooms: {
          ...s.rooms,
          [roomId]: {
            ...room,
            messages: nextMsgs,
            lastActivityTs: Math.max(room.lastActivityTs, msg.ts),
            lastPreview: previewForMessage(msg),
            lastSender: msg.sender,
          },
        },
      };
    });
  }

  confirmOptimisticMessage(roomId: string, txnId: string, realEventId: string): void {
    this.state.update((s) => {
      const room = s.rooms[roomId];
      if (!room) return s;
      const alreadySynced = room.messages.some((m) => m.id === realEventId);
      const nextMsgs = alreadySynced
        ? room.messages.filter((m) => m.txnId !== txnId)
        : room.messages.map((m) =>
            m.txnId === txnId ? { ...m, id: realEventId, status: "sent" as const } : m,
          );
      return {
        ...s,
        rooms: {
          ...s.rooms,
          [roomId]: { ...room, messages: nextMsgs },
        },
      };
    });
  }

  failOptimisticMessage(roomId: string, txnId: string): void {
    this.state.update((s) => {
      const room = s.rooms[roomId];
      if (!room) return s;
      return {
        ...s,
        rooms: {
          ...s.rooms,
          [roomId]: {
            ...room,
            messages: room.messages.map((m) =>
              m.txnId === txnId ? { ...m, status: "failed" as const } : m,
            ),
          },
        },
      };
    });
  }

  applyLocalEdit(roomId: string, eventId: string, body: string, formattedBody?: string): void {
    this.state.update((s) => {
      const room = s.rooms[roomId];
      if (!room) return s;
      return {
        ...s,
        rooms: {
          ...s.rooms,
          [roomId]: {
            ...room,
            messages: room.messages.map((m) =>
              m.id === eventId ? { ...m, body, formattedBody, edited: true } : m,
            ),
          },
        },
      };
    });
  }

  applyLocalRedaction(roomId: string, eventId: string): void {
    this.state.update((s) => {
      const room = s.rooms[roomId];
      if (!room) return s;
      return {
        ...s,
        rooms: {
          ...s.rooms,
          [roomId]: {
            ...room,
            messages: room.messages.map((m) =>
              m.id === eventId
                ? { ...m, body: "", formattedBody: undefined, attachment: undefined, redacted: true }
                : m,
            ),
          },
        },
      };
    });
  }

  toggleLocalReaction(roomId: string, eventId: string, key: string, reactionEventId?: string): void {
    this.state.update((s) => {
      const room = s.rooms[roomId];
      if (!room) return s;
      const selfId = s.selfId;
      const messages = room.messages.map((m) => {
        if (m.id !== eventId) return m;
        const existing = m.reactions.find((r) => r.key === key);
        if (existing?.mine) {
          const senders = existing.senders.filter((id) => id !== selfId);
          return {
            ...m,
            reactions:
              senders.length === 0
                ? m.reactions.filter((r) => r.key !== key)
                : m.reactions.map((r) =>
                    r.key === key ? { ...r, senders, mine: false, myEventId: undefined } : r,
                  ),
          };
        }
        if (existing) {
          return {
            ...m,
            reactions: m.reactions.map((r) =>
              r.key === key
                ? {
                    ...r,
                    senders: [...r.senders, selfId],
                    mine: true,
                    myEventId: reactionEventId ?? r.myEventId,
                  }
                : r,
            ),
          };
        }
        return {
          ...m,
          reactions: [
            ...m.reactions,
            { key, senders: [selfId], mine: true, myEventId: reactionEventId },
          ],
        };
      });
      return {
        ...s,
        rooms: { ...s.rooms, [roomId]: { ...room, messages } },
      };
    });
  }

  removeRoom(roomId: string): void {
    this.state.update((s) => {
      const rooms = { ...s.rooms };
      delete rooms[roomId];
      const selectedRoomId =
        s.selectedRoomId === roomId
          ? Object.values(rooms).find((r) => !r.isSpace && r.membership === "join")?.id ?? null
          : s.selectedRoomId;
      return { ...s, rooms, selectedRoomId };
    });
  }

  prependOlderMessages(roomId: string, events: MatrixEvent[], nextPrevBatch: string | null): void {
    this.state.update((s) => {
      const room = s.rooms[roomId];
      if (!room) return s;
      const clone: Room = {
        ...room,
        members: { ...room.members },
        messages: [...room.messages],
        receipts: { ...room.receipts },
        userLastRead: { ...room.userLastRead },
      };
      const users = { ...s.users };
      // `/messages?dir=b` returns newest first; reverse to chronological order
      const chronological = [...events].reverse();
      const olderMsgs: ChatMessage[] = [];
      for (const ev of chronological) {
        const parsed = this.parseTimelineEvent(clone, users, s.selfId, ev, false);
        if (parsed) olderMsgs.push(parsed);
      }
      const existingIds = new Set(clone.messages.map((m) => m.id));
      const uniqueOlder = olderMsgs.filter((m) => !existingIds.has(m.id));
      clone.messages = [...uniqueOlder, ...clone.messages];
      clone.prevBatch = nextPrevBatch;
      clone.hasMore = !!nextPrevBatch && events.length > 0;
      return {
        ...s,
        users,
        rooms: { ...s.rooms, [roomId]: clone },
      };
    });
  }

  applySync(res: SyncResponse): void {
    this.state.update((s) => {
      const users: Record<string, UserProfile> = { ...s.users };
      const rooms: Record<string, Room> = { ...s.rooms };
      let directMap: Record<string, string> = { ...s.directMap };

      // 1. Account data (m.direct)
      for (const ev of res.account_data?.events ?? []) {
        if (ev.type === "m.direct" && ev.content) {
          const nextDirect: Record<string, string> = {};
          for (const [peerId, roomIds] of Object.entries(ev.content)) {
            if (Array.isArray(roomIds)) {
              for (const rid of roomIds) {
                if (typeof rid === "string") nextDirect[rid] = peerId;
              }
            }
          }
          directMap = nextDirect;
        }
      }

      // 2. Presence events
      for (const ev of res.presence?.events ?? []) {
        if (ev.type === "m.presence" && ev.sender && ev.content) {
          const prev = users[ev.sender] ?? {
            id: ev.sender,
            displayName: shortUserId(ev.sender),
            presence: "offline" as PresenceState,
          };
          const p = ev.content.presence;
          const presence: PresenceState =
            p === "online" || p === "unavailable" || p === "offline" ? p : prev.presence;
          users[ev.sender] = {
            ...prev,
            presence,
            statusMsg:
              typeof ev.content.status_msg === "string"
                ? ev.content.status_msg
                : prev.statusMsg,
            lastActiveAgo:
              typeof ev.content.last_active_ago === "number"
                ? ev.content.last_active_ago
                : prev.lastActiveAgo,
            currentlyActive:
              typeof ev.content.currently_active === "boolean"
                ? ev.content.currently_active
                : prev.currentlyActive,
          };
        }
      }

      // 3. Joined rooms
      const joined = res.rooms?.join ?? {};
      for (const [roomId, jr] of Object.entries(joined)) {
        const existing = rooms[roomId] ?? createEmptyRoom(roomId, "join");
        const room = this.mergeJoinedRoom(existing, jr, users, s.selfId, directMap);
        rooms[roomId] = room;
      }

      // 4. Invited rooms
      const invited = res.rooms?.invite ?? {};
      for (const [roomId, ir] of Object.entries(invited)) {
        const existing = rooms[roomId] ?? createEmptyRoom(roomId, "invite");
        const room: Room = {
          ...existing,
          membership: "invite",
          members: { ...existing.members },
        };
        for (const ev of ir.invite_state?.events ?? []) {
          this.applyStateEvent(room, users, ev);
          if (ev.type === "m.room.member" && ev.state_key === s.selfId && ev.sender) {
            room.inviter = ev.sender;
            if (ev.content?.is_direct === true) {
              room.isDirect = true;
              room.dmUserId = ev.sender;
            }
          }
        }
        rooms[roomId] = room;
      }

      // 5. Left rooms
      for (const roomId of Object.keys(res.rooms?.leave ?? {})) {
        delete rooms[roomId];
      }

      // Re-apply m.direct markings across all rooms
      for (const [rid, peer] of Object.entries(directMap)) {
        const r = rooms[rid];
        if (r && !r.isSpace && (!r.isDirect || r.dmUserId !== peer)) {
          rooms[rid] = { ...r, isDirect: true, dmUserId: peer };
        }
      }

      // Auto-select first active conversation if none selected yet
      let selectedRoomId = s.selectedRoomId;
      if (!selectedRoomId || !rooms[selectedRoomId]) {
        const chats = Object.values(rooms)
          .filter((r) => !r.isSpace && r.membership === "join")
          .sort((a, b) => b.lastActivityTs - a.lastActivityTs);
        selectedRoomId = chats[0]?.id ?? null;
      }

      return {
        ...s,
        connection: "online",
        statusDetail: "",
        users,
        rooms,
        directMap,
        selectedRoomId,
      };
    });
  }

  private mergeJoinedRoom(
    prev: Room,
    jr: JoinedRoomSync,
    users: Record<string, UserProfile>,
    selfId: string,
    directMap: Record<string, string>,
  ): Room {
    const room: Room = {
      ...prev,
      membership: "join",
      members: { ...prev.members },
      spaceChildren: [...prev.spaceChildren],
      messages: [...prev.messages],
      typingUserIds: [...prev.typingUserIds],
      receipts: { ...prev.receipts },
      userLastRead: { ...prev.userLastRead },
    };

    if (jr.summary) {
      if (Array.isArray(jr.summary["m.heroes"])) {
        room.heroes = jr.summary["m.heroes"];
      }
      const joinedCount = jr.summary["m.joined_member_count"];
      const invitedCount = jr.summary["m.invited_member_count"] ?? 0;
      if (typeof joinedCount === "number") {
        room.memberCount = joinedCount + invitedCount;
      }
    }

    // Apply state events
    for (const ev of jr.state?.events ?? []) {
      this.applyStateEvent(room, users, ev);
    }

    // Apply timeline events
    const timeline = jr.timeline;
    if (timeline) {
      if (timeline.limited) {
        room.messages = [];
        room.prevBatch = timeline.prev_batch ?? null;
        room.hasMore = !!timeline.prev_batch;
      } else if (!room.prevBatch && timeline.prev_batch) {
        room.prevBatch = timeline.prev_batch;
      }
      for (const ev of timeline.events ?? []) {
        if (ev.state_key !== undefined) {
          this.applyStateEvent(room, users, ev);
        }
        const msg = this.parseTimelineEvent(room, users, selfId, ev, true);
        if (msg) {
          const txnId = ev.unsigned?.transaction_id;
          const dupIdx = room.messages.findIndex(
            (m) => m.id === msg.id || (txnId && m.txnId === txnId),
          );
          if (dupIdx >= 0) {
            // Preserve existing reactions if merging echo
            const existing = room.messages[dupIdx]!;
            room.messages[dupIdx] = {
              ...msg,
              reactions: existing.reactions.length > 0 ? existing.reactions : msg.reactions,
            };
          } else {
            room.messages.push(msg);
          }
          if (msg.ts >= room.lastActivityTs) {
            room.lastActivityTs = msg.ts;
            room.lastPreview = previewForMessage(msg);
            room.lastSender = msg.sender;
          }
        }
      }
    }

    // Apply ephemeral events (typing & read receipts)
    for (const ev of jr.ephemeral?.events ?? []) {
      if (ev.type === "m.typing" && ev.content) {
        const ids = Array.isArray(ev.content.user_ids)
          ? (ev.content.user_ids as unknown[]).filter(
              (x): x is string => typeof x === "string" && x !== selfId,
            )
          : [];
        room.typingUserIds = ids;
      } else if (ev.type === "m.receipt" && ev.content) {
        for (const [eventId, receiptTypes] of Object.entries(ev.content)) {
          if (!receiptTypes || typeof receiptTypes !== "object") continue;
          const rt = receiptTypes as Record<string, unknown>;
          const readMap = (rt["m.read"] ?? rt["m.read.private"]) as
            | Record<string, { ts?: number }>
            | undefined;
          if (!readMap || typeof readMap !== "object") continue;
          const list = [...(room.receipts[eventId] ?? [])];
          for (const [uid, meta] of Object.entries(readMap)) {
            const ts = typeof meta?.ts === "number" ? meta.ts : Date.now();
            // Remove user from previous event receipt list
            const prevEvId = room.userLastRead[uid];
            if (prevEvId && prevEvId !== eventId && room.receipts[prevEvId]) {
              room.receipts[prevEvId] = room.receipts[prevEvId]!.filter(
                (r) => r.userId !== uid,
              );
            }
            room.userLastRead[uid] = eventId;
            const idx = list.findIndex((r) => r.userId === uid);
            const rec: ReadReceipt = { userId: uid, ts };
            if (idx >= 0) list[idx] = rec;
            else list.push(rec);
          }
          room.receipts[eventId] = list;
        }
      }
    }

    // Unread counts
    if (jr.unread_notifications) {
      if (typeof jr.unread_notifications.notification_count === "number") {
        room.unreadCount = jr.unread_notifications.notification_count;
      }
      if (typeof jr.unread_notifications.highlight_count === "number") {
        room.highlightCount = jr.unread_notifications.highlight_count;
      }
    }

    // DM classification (m.direct or 2-person unnamed room)
    if (!room.isSpace) {
      if (directMap[room.id]) {
        room.isDirect = true;
        room.dmUserId = directMap[room.id];
      } else if (
        !room.name &&
        !room.canonicalAlias &&
        room.heroes.length === 1 &&
        (room.memberCount === 0 || room.memberCount <= 2)
      ) {
        room.isDirect = true;
        room.dmUserId = room.heroes[0];
      }
    }

    if (room.memberCount === 0) {
      room.memberCount = Object.values(room.members).filter(
        (m) => m.membership === "join",
      ).length;
    }

    return room;
  }

  private applyStateEvent(
    room: Room,
    users: Record<string, UserProfile>,
    ev: MatrixEvent,
  ): void {
    const content = ev.content ?? {};
    switch (ev.type) {
      case "m.room.create":
        if (content.type === "m.space") room.isSpace = true;
        break;
      case "m.space.child":
        if (ev.state_key) {
          const via = content.via;
          const active = Array.isArray(via) && via.length > 0;
          if (active) {
            if (!room.spaceChildren.includes(ev.state_key)) {
              room.spaceChildren.push(ev.state_key);
            }
          } else {
            room.spaceChildren = room.spaceChildren.filter((c) => c !== ev.state_key);
          }
        }
        break;
      case "m.room.name":
        if (typeof content.name === "string") room.name = content.name;
        break;
      case "m.room.canonical_alias":
        if (typeof content.alias === "string") room.canonicalAlias = content.alias;
        break;
      case "m.room.topic":
        if (typeof content.topic === "string") room.topic = content.topic;
        break;
      case "m.room.avatar":
        if (typeof content.url === "string") room.avatarUrl = content.url;
        break;
      case "m.room.encryption":
        if (typeof content.algorithm === "string") room.isEncrypted = true;
        break;
      case "m.room.member": {
        const uid = ev.state_key;
        if (!uid) break;
        const membership =
          typeof content.membership === "string" ? content.membership : "join";
        const displayName =
          typeof content.displayname === "string" ? content.displayname : undefined;
        const avatarUrl =
          typeof content.avatar_url === "string" ? content.avatar_url : undefined;
        room.members[uid] = { userId: uid, displayName, avatarUrl, membership };
        const existingUser = users[uid] ?? {
          id: uid,
          displayName: shortUserId(uid),
          presence: "offline" as PresenceState,
        };
        users[uid] = {
          ...existingUser,
          displayName: displayName?.trim() || existingUser.displayName,
          avatarUrl: avatarUrl || existingUser.avatarUrl,
        };
        break;
      }
    }
  }

  private parseTimelineEvent(
    room: Room,
    _users: Record<string, UserProfile>,
    selfId: string,
    ev: MatrixEvent,
    mutateExisting: boolean,
  ): ChatMessage | null {
    const id = ev.event_id;
    const sender = ev.sender ?? "";
    const ts = ev.origin_server_ts ?? Date.now();
    const content = ev.content ?? {};

    if (!id) return null;

    // Redaction
    if (ev.type === "m.room.redaction") {
      const targetId = ev.redacts || (typeof content.redacts === "string" ? content.redacts : "");
      if (targetId && mutateExisting) {
        for (let i = 0; i < room.messages.length; i++) {
          const m = room.messages[i]!;
          if (m.id === targetId) {
            room.messages[i] = {
              ...m,
              body: "",
              formattedBody: undefined,
              attachment: undefined,
              redacted: true,
            };
          } else if (m.reactions.some((r) => r.myEventId === targetId)) {
            room.messages[i] = {
              ...m,
              reactions: m.reactions
                .map((r) =>
                  r.myEventId === targetId
                    ? {
                        ...r,
                        senders: r.senders.filter((u) => u !== sender),
                        mine: r.mine && sender !== selfId,
                        myEventId: undefined,
                      }
                    : r,
                )
                .filter((r) => r.senders.length > 0),
            };
          }
        }
      }
      return null;
    }

    // Reaction
    if (ev.type === "m.reaction") {
      const rel = content["m.relates_to"] as Record<string, unknown> | undefined;
      if (
        rel?.rel_type === "m.annotation" &&
        typeof rel.event_id === "string" &&
        typeof rel.key === "string" &&
        mutateExisting
      ) {
        const targetIdx = room.messages.findIndex((m) => m.id === rel.event_id);
        if (targetIdx >= 0) {
          const target = room.messages[targetIdx]!;
          const key = rel.key;
          const existing = target.reactions.find((r) => r.key === key);
          if (existing) {
            if (!existing.senders.includes(sender)) {
              room.messages[targetIdx] = {
                ...target,
                reactions: target.reactions.map((r) =>
                  r.key === key
                    ? {
                        ...r,
                        senders: [...r.senders, sender],
                        mine: r.mine || sender === selfId,
                        myEventId: sender === selfId ? id : r.myEventId,
                      }
                    : r,
                ),
              };
            }
          } else {
            room.messages[targetIdx] = {
              ...target,
              reactions: [
                ...target.reactions,
                {
                  key,
                  senders: [sender],
                  mine: sender === selfId,
                  myEventId: sender === selfId ? id : undefined,
                },
              ],
            };
          }
        }
      }
      return null;
    }

    // Encrypted message placeholder
    if (ev.type === "m.room.encrypted") {
      return {
        id,
        roomId: room.id,
        sender,
        ts,
        body: "Encrypted message (E2EE decryption unavailable in minimal mode)",
        msgtype: "m.text",
        reactions: [],
        status: "sent",
        encryptedPlaceholder: true,
      };
    }

    if (ev.type !== "m.room.message") return null;

    // Redacted message event
    if (ev.unsigned?.redacted_because || Object.keys(content).length === 0) {
      return {
        id,
        roomId: room.id,
        sender,
        ts,
        body: "",
        msgtype: "m.text",
        reactions: [],
        redacted: true,
        status: "sent",
      };
    }

    // Edit (`m.replace`)
    const rel = content["m.relates_to"] as Record<string, unknown> | undefined;
    if (rel?.rel_type === "m.replace" && typeof rel.event_id === "string") {
      if (mutateExisting) {
        const newContent = (content["m.new_content"] ?? content) as Record<string, unknown>;
        const newBody = typeof newContent.body === "string" ? newContent.body : "";
        const newFormatted =
          newContent.format === "org.matrix.custom.html" &&
          typeof newContent.formatted_body === "string"
            ? newContent.formatted_body
            : undefined;
        const idx = room.messages.findIndex((m) => m.id === rel.event_id);
        if (idx >= 0) {
          const prev = room.messages[idx]!;
          room.messages[idx] = {
            ...prev,
            body: newBody,
            formattedBody: newFormatted,
            edited: true,
          };
        }
      }
      return null;
    }

    const msgtype = typeof content.msgtype === "string" ? content.msgtype : "m.text";
    const body = typeof content.body === "string" ? content.body : "";
    const formattedBody =
      content.format === "org.matrix.custom.html" &&
      typeof content.formatted_body === "string"
        ? content.formatted_body
        : undefined;
    const replyTo = (rel?.["m.in_reply_to"] as Record<string, unknown> | undefined)
      ?.event_id;
    const attachment = parseAttachment(msgtype, content);

    return {
      id,
      roomId: room.id,
      sender,
      ts,
      body,
      formattedBody,
      msgtype,
      attachment,
      reactions: [],
      replyToId: typeof replyTo === "string" ? replyTo : undefined,
      status: "sent",
    };
  }

  /** Fast local search across loaded messages in one room or all rooms. */
  searchLocal(query: string, roomId?: string | null): SearchHit[] {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const s = this.state();
    const hits: SearchHit[] = [];
    const targetRooms = roomId
      ? s.rooms[roomId]
        ? [s.rooms[roomId]!]
        : []
      : Object.values(s.rooms).filter((r) => !r.isSpace && r.membership === "join");

    for (const room of targetRooms) {
      const rName = roomDisplayName(room, s.users, s.selfId);
      for (const m of room.messages) {
        if (m.redacted) continue;
        const hay = `${m.body} ${m.attachment?.filename ?? ""}`.toLowerCase();
        if (hay.includes(q)) {
          hits.push({
            eventId: m.id,
            roomId: room.id,
            roomName: rName,
            sender: m.sender,
            ts: m.ts,
            body: m.body || m.attachment?.filename || "",
            source: "local",
          });
        }
      }
    }
    hits.sort((a, b) => b.ts - a.ts);
    return hits.slice(0, 60);
  }
}
