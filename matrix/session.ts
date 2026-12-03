import { Storage } from "nsh";
import {
  bytesToDataUrl,
  diskImageGet,
  diskImagePut,
  getMemImageUrl,
  setMemImageUrl,
} from "../imageCache";
import type { AppPaths } from "../paths";
import { readPendingBytes, type PendingAttachment } from "../ui/pendingFiles";
import { MatrixClient, MatrixError, nextTxnId } from "./client";
import { createDemoState } from "./demo";
import { markdownToMatrixHtml } from "./markdown";
import type { MatrixStore } from "./store";
import {
  roomDisplayName,
  type ChatMessage,
  type MatrixCredentials,
  type PresenceState,
  type SearchHit,
} from "./types";

const SESSION_KEY = "com.gammagamma.hardline.session.v1";

export class MatrixSession {
  private client: MatrixClient | null = null;
  private syncAbort: AbortController | null = null;
  private running = false;
  private nextBatch: string | null = null;
  private typingLastSent: Record<string, number> = {};
  private typingTimers: Record<string, ReturnType<typeof setTimeout>> = {};
  private lastReadSent: Record<string, string> = {};
  private inflightMedia = new Map<string, Promise<string | null>>();

  constructor(
    readonly store: MatrixStore,
    readonly paths: AppPaths,
  ) {}

  get authenticated(): boolean {
    return this.client !== null || this.store.state().isDemo;
  }

  async restoreSavedSession(): Promise<boolean> {
    try {
      const raw = await Storage.getItem(SESSION_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw) as Partial<MatrixCredentials>;
      if (!parsed.homeserver || !parsed.userId || !parsed.accessToken) {
        return false;
      }
      this.startWithCredentials({
        homeserver: parsed.homeserver,
        userId: parsed.userId,
        accessToken: parsed.accessToken,
        deviceId: parsed.deviceId,
      });
      return true;
    } catch {
      return false;
    }
  }

  async loginWithPassword(
    homeserver: string,
    username: string,
    password: string,
  ): Promise<void> {
    const creds = await MatrixClient.loginPassword(homeserver, username, password);
    await Storage.setItem(SESSION_KEY, JSON.stringify(creds)).catch(() => undefined);
    this.startWithCredentials(creds);
  }

  async loginWithToken(homeserver: string, accessToken: string): Promise<void> {
    const creds = await MatrixClient.loginWithToken(homeserver, accessToken);
    await Storage.setItem(SESSION_KEY, JSON.stringify(creds)).catch(() => undefined);
    this.startWithCredentials(creds);
  }

  enterDemoMode(): void {
    this.stopSync();
    this.client = null;
    this.store.state.set(createDemoState());
  }

  async signOut(): Promise<void> {
    const cli = this.client;
    this.stopSync();
    this.client = null;
    this.nextBatch = null;
    this.lastReadSent = {};
    this.typingLastSent = {};
    await Storage.removeItem(SESSION_KEY).catch(() => undefined);
    this.store.reset();
    if (cli) {
      void cli.logout();
    }
  }

  private startWithCredentials(creds: MatrixCredentials): void {
    this.stopSync();
    this.client = new MatrixClient(creds);
    this.nextBatch = null;
    this.store.reset();
    this.store.setSessionInfo(creds.userId, creds.homeserver, "connecting", false);
    void this.client
      .getProfile(creds.userId)
      .then((p) => this.store.setSelfProfile(p.displayname, p.avatar_url))
      .catch(() => undefined);
    this.startSyncLoop();
  }

  private stopSync(): void {
    this.running = false;
    if (this.syncAbort) {
      this.syncAbort.abort();
      this.syncAbort = null;
    }
    for (const t of Object.values(this.typingTimers)) clearTimeout(t);
    this.typingTimers = {};
  }

  private startSyncLoop(): void {
    if (!this.client) return;
    this.running = true;
    void this.runSyncLoop();
  }

  private async runSyncLoop(): Promise<void> {
    let backoffMs = 1000;
    while (this.running && this.client) {
      const cli = this.client;
      const ac = new AbortController();
      this.syncAbort = ac;
      try {
        if (!this.nextBatch) {
          this.store.setConnection("syncing", "Initial sync…");
        }
        const timeout = this.nextBatch ? 30000 : 0;
        const res = await cli.sync(this.nextBatch, timeout, ac.signal);
        if (!this.running || this.client !== cli) break;
        this.nextBatch = res.next_batch;
        this.store.applySync(res);
        backoffMs = 1000;
      } catch (err) {
        if (!this.running || this.client !== cli) break;
        if (err instanceof MatrixError && err.status === 401) {
          this.store.setConnection("offline", "Session expired — please sign in again");
          this.store.toast("Matrix session expired");
          await Storage.removeItem(SESSION_KEY).catch(() => undefined);
          this.running = false;
          break;
        }
        const detail =
          err instanceof Error ? err.message : "Network error — retrying…";
        this.store.setConnection("reconnecting", detail);
        await new Promise((r) => setTimeout(r, backoffMs));
        backoffMs = Math.min(30000, backoffMs * 2);
      }
    }
  }

  async sendMessage(
    roomId: string,
    text: string,
    attachments: PendingAttachment[] = [],
    replyToId?: string,
  ): Promise<void> {
    const trimmed = text.trim();
    if (!trimmed && attachments.length === 0) return;

    this.notifyTypingStopped(roomId);

    // Demo mode: append locally with simulated read receipt
    if (this.store.state().isDemo) {
      const selfId = this.store.state().selfId;
      if (attachments.length > 0) {
        for (let i = 0; i < attachments.length; i++) {
          const att = attachments[i]!;
          const caption = i === 0 ? trimmed : "";
          const msg: ChatMessage = {
            id: `$demo_${Date.now()}_${i}`,
            roomId,
            sender: selfId,
            ts: Date.now(),
            body: caption || att.name,
            formattedBody: caption ? markdownToMatrixHtml(caption) : undefined,
            msgtype: att.isImage ? "m.image" : "m.file",
            attachment: {
              kind: att.isImage ? "image" : "file",
              directUrl: att.previewUrl,
              filename: att.name,
              mimetype: att.mimetype,
              size: att.size,
            },
            reactions: [],
            replyToId: i === 0 ? replyToId : undefined,
            status: "sent",
          };
          this.store.addOptimisticMessage(roomId, msg);
        }
      } else {
        const msg: ChatMessage = {
          id: `$demo_${Date.now()}`,
          roomId,
          sender: selfId,
          ts: Date.now(),
          body: trimmed,
          formattedBody: markdownToMatrixHtml(trimmed),
          msgtype: "m.text",
          reactions: [],
          replyToId,
          status: "sent",
        };
        this.store.addOptimisticMessage(roomId, msg);
      }
      return;
    }

    const cli = this.client;
    if (!cli) return;

    // Upload & send attachments
    if (attachments.length > 0) {
      for (let i = 0; i < attachments.length; i++) {
        const att = attachments[i]!;
        const caption = i === 0 ? trimmed : "";
        const txnId = nextTxnId();
        const optimistic: ChatMessage = {
          id: `local:${txnId}`,
          roomId,
          sender: cli.userId,
          ts: Date.now(),
          body: caption || att.name,
          msgtype: att.isImage ? "m.image" : "m.file",
          attachment: {
            kind: att.isImage ? "image" : "file",
            directUrl: att.previewUrl,
            filename: att.name,
            mimetype: att.mimetype,
            size: att.size,
          },
          reactions: [],
          status: "sending",
          txnId,
        };
        this.store.addOptimisticMessage(roomId, optimistic);
        try {
          const bytes = await readPendingBytes(att);
          if (!bytes) throw new Error("Could not read attachment bytes");
          const mxcUrl = await cli.uploadMedia(bytes, att.mimetype, att.name);
          const sent = await cli.sendMediaMessage(roomId, {
            msgtype: att.isImage ? "m.image" : "m.file",
            mxcUrl,
            filename: att.name,
            mimetype: att.mimetype,
            size: bytes.length,
            caption,
            txnId,
          });
          this.store.confirmOptimisticMessage(roomId, txnId, sent.event_id);
        } catch (err) {
          this.store.failOptimisticMessage(roomId, txnId);
          this.store.toast(
            err instanceof Error ? err.message : `Failed to upload ${att.name}`,
          );
        }
      }
      return;
    }

    // Text message
    const txnId = nextTxnId();
    const formatted = markdownToMatrixHtml(trimmed);
    const optimistic: ChatMessage = {
      id: `local:${txnId}`,
      roomId,
      sender: cli.userId,
      ts: Date.now(),
      body: trimmed,
      formattedBody: formatted,
      msgtype: "m.text",
      reactions: [],
      replyToId,
      status: "sending",
      txnId,
    };
    this.store.addOptimisticMessage(roomId, optimistic);
    try {
      const sent = await cli.sendText(roomId, trimmed, txnId, formatted, replyToId);
      this.store.confirmOptimisticMessage(roomId, txnId, sent.event_id);
    } catch (err) {
      this.store.failOptimisticMessage(roomId, txnId);
      this.store.toast(err instanceof Error ? err.message : "Failed to send message");
    }
  }

  async editMessage(roomId: string, eventId: string, nextBody: string): Promise<void> {
    const trimmed = nextBody.trim();
    if (!trimmed) return;
    const formatted = markdownToMatrixHtml(trimmed);
    this.store.applyLocalEdit(roomId, eventId, trimmed, formatted);
    if (this.store.state().isDemo || !this.client) return;
    try {
      await this.client.editText(roomId, eventId, trimmed, formatted);
    } catch (err) {
      this.store.toast(err instanceof Error ? err.message : "Failed to edit message");
    }
  }

  async deleteMessage(roomId: string, eventId: string): Promise<void> {
    this.store.applyLocalRedaction(roomId, eventId);
    if (this.store.state().isDemo || !this.client) return;
    try {
      await this.client.redactEvent(roomId, eventId);
    } catch (err) {
      this.store.toast(err instanceof Error ? err.message : "Failed to delete message");
    }
  }

  async toggleReaction(roomId: string, eventId: string, key: string): Promise<void> {
    const room = this.store.state().rooms[roomId];
    const msg = room?.messages.find((m) => m.id === eventId);
    const existing = msg?.reactions.find((r) => r.key === key && r.mine);

    this.store.toggleLocalReaction(roomId, eventId, key);

    if (this.store.state().isDemo || !this.client) return;
    try {
      if (existing) {
        if (existing.myEventId) {
          await this.client.redactEvent(roomId, existing.myEventId);
        }
      } else {
        const res = await this.client.sendReaction(roomId, eventId, key);
        // Save reaction event id so subsequent toggle can redact it
        this.store.state.update((s) => {
          const r = s.rooms[roomId];
          if (!r) return s;
          return {
            ...s,
            rooms: {
              ...s.rooms,
              [roomId]: {
                ...r,
                messages: r.messages.map((m) =>
                  m.id === eventId
                    ? {
                        ...m,
                        reactions: m.reactions.map((rx) =>
                          rx.key === key && rx.mine ? { ...rx, myEventId: res.event_id } : rx,
                        ),
                      }
                    : m,
                ),
              },
            },
          };
        });
      }
    } catch (err) {
      this.store.toast(err instanceof Error ? err.message : "Reaction failed");
    }
  }

  async loadOlderMessages(roomId: string): Promise<void> {
    if (this.store.state().isDemo || !this.client) return;
    const room = this.store.state().rooms[roomId];
    if (!room || !room.hasMore || !room.prevBatch) return;
    try {
      const res = await this.client.getRoomMessages(roomId, room.prevBatch, 30);
      this.store.prependOlderMessages(roomId, res.chunk, res.end ?? null);
    } catch {
      /* ignore */
    }
  }

  notifyTyping(roomId: string): void {
    if (this.store.state().isDemo || !this.client) return;
    const now = Date.now();
    const last = this.typingLastSent[roomId] ?? 0;
    if (now - last > 8000) {
      this.typingLastSent[roomId] = now;
      void this.client.sendTyping(roomId, true, 15000).catch(() => undefined);
    }
    if (this.typingTimers[roomId]) clearTimeout(this.typingTimers[roomId]);
    this.typingTimers[roomId] = setTimeout(() => {
      this.notifyTypingStopped(roomId);
    }, 6000);
  }

  notifyTypingStopped(roomId: string): void {
    if (this.typingTimers[roomId]) {
      clearTimeout(this.typingTimers[roomId]);
      delete this.typingTimers[roomId];
    }
    if (this.typingLastSent[roomId]) {
      delete this.typingLastSent[roomId];
      if (this.client) {
        void this.client.sendTyping(roomId, false).catch(() => undefined);
      }
    }
  }

  markRead(roomId: string, eventId: string): void {
    if (!eventId || eventId.startsWith("local:")) return;
    this.store.clearRoomUnread(roomId);
    if (this.lastReadSent[roomId] === eventId) return;
    this.lastReadSent[roomId] = eventId;
    if (this.store.state().isDemo || !this.client) return;
    void this.client.sendReadReceipt(roomId, eventId).catch(() => undefined);
  }

  async setPresence(presence: PresenceState, statusMsg?: string): Promise<void> {
    this.store.setSelfPresence(presence, statusMsg);
    if (this.store.state().isDemo || !this.client) return;
    try {
      await this.client.setPresence(presence, statusMsg);
    } catch {
      /* some homeservers disable presence */
    }
  }

  /**
   * Search either the current room or all chats.
   * Combines instant local results with live Matrix server `/search`.
   */
  async search(query: string, roomId?: string | null): Promise<SearchHit[]> {
    const q = query.trim();
    if (!q) return [];
    const localHits = this.store.searchLocal(q, roomId);
    if (this.store.state().isDemo || !this.client) {
      return localHits;
    }
    try {
      const serverEvents = await this.client.searchEvents(q, roomId ?? undefined);
      const state = this.store.state();
      const byId = new Map<string, SearchHit>();
      for (const h of localHits) byId.set(h.eventId, h);
      for (const item of serverEvents) {
        const ev = item.result;
        if (!ev.event_id || !ev.room_id) continue;
        if (byId.has(ev.event_id)) continue;
        const body = typeof ev.content?.body === "string" ? ev.content.body : "";
        if (!body) continue;
        const room = state.rooms[ev.room_id];
        byId.set(ev.event_id, {
          eventId: ev.event_id,
          roomId: ev.room_id,
          roomName: room ? roomDisplayName(room, state.users, state.selfId) : ev.room_id,
          sender: ev.sender ?? "",
          ts: ev.origin_server_ts ?? 0,
          body,
          source: "server",
        });
      }
      return [...byId.values()].sort((a, b) => b.ts - a.ts);
    } catch {
      return localHits;
    }
  }

  async joinRoom(roomIdOrAlias: string): Promise<string | null> {
    if (this.store.state().isDemo) {
      this.store.toast("Sign in to a Matrix homeserver to join live rooms");
      return null;
    }
    if (!this.client) return null;
    const res = await this.client.joinRoom(roomIdOrAlias);
    this.store.selectRoom(res.room_id);
    this.store.toast(`Joined ${roomIdOrAlias}`);
    return res.room_id;
  }

  async createRoom(opts: {
    name?: string;
    topic?: string;
    isDirect?: boolean;
    invite?: string[];
  }): Promise<string | null> {
    if (this.store.state().isDemo) {
      this.store.toast("Sign in to a Matrix homeserver to create rooms");
      return null;
    }
    if (!this.client) return null;
    const res = await this.client.createRoom(opts);
    this.store.selectRoom(res.room_id);
    this.store.toast(opts.isDirect ? "Direct chat created" : `Created ${opts.name || "room"}`);
    return res.room_id;
  }

  async leaveRoom(roomId: string): Promise<void> {
    if (this.store.state().isDemo) {
      this.store.removeRoom(roomId);
      this.store.toast("Left room");
      return;
    }
    if (!this.client) return;
    await this.client.leaveRoom(roomId);
    this.store.removeRoom(roomId);
    this.store.toast("Left room");
  }

  /** Resolve an `mxc://` URI to a displayable `data:` URL (authenticated + disk cached). */
  async resolveMediaUrl(
    mxcUrl: string,
    thumb?: { width: number; height: number; method?: "crop" | "scale" },
  ): Promise<string | null> {
    if (!mxcUrl) return null;
    if (mxcUrl.startsWith("data:") || mxcUrl.startsWith("http://") || mxcUrl.startsWith("https://")) {
      return mxcUrl;
    }
    const cacheKey = thumb
      ? `${mxcUrl}#${thumb.width}x${thumb.height}:${thumb.method ?? "scale"}`
      : mxcUrl;
    const mem = getMemImageUrl(cacheKey);
    if (mem) return mem;

    const existing = this.inflightMedia.get(cacheKey);
    if (existing) return existing;

    const task = (async (): Promise<string | null> => {
      try {
        const fromDisk = await diskImageGet(this.paths, cacheKey);
        if (fromDisk && fromDisk.length > 0) {
          const url = bytesToDataUrl("image/png", fromDisk);
          setMemImageUrl(cacheKey, url);
          return url;
        }
        if (!this.client) return null;
        const { bytes, mimetype } = await this.client.downloadMedia(mxcUrl, thumb);
        await diskImagePut(this.paths, cacheKey, bytes);
        const url = bytesToDataUrl(mimetype, bytes);
        setMemImageUrl(cacheKey, url);
        return url;
      } catch {
        return null;
      } finally {
        this.inflightMedia.delete(cacheKey);
      }
    })();

    this.inflightMedia.set(cacheKey, task);
    return task;
  }

  async downloadRawMedia(mxcUrl: string): Promise<Uint8Array | null> {
    if (!this.client) return null;
    try {
      const { bytes } = await this.client.downloadMedia(mxcUrl);
      return bytes;
    } catch {
      return null;
    }
  }
}
