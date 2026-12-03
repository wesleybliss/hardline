import type { MatrixCredentials, PresenceState } from "./types";

export class MatrixError extends Error {
  readonly status: number;
  readonly errcode?: string;

  constructor(message: string, status: number, errcode?: string) {
    super(message);
    this.name = "MatrixError";
    this.status = status;
    this.errcode = errcode;
  }
}

export type SyncResponse = {
  next_batch: string;
  account_data?: { events?: MatrixEvent[] };
  presence?: { events?: MatrixEvent[] };
  rooms?: {
    join?: Record<string, JoinedRoomSync>;
    invite?: Record<string, InvitedRoomSync>;
    leave?: Record<string, unknown>;
  };
};

export type JoinedRoomSync = {
  summary?: {
    "m.heroes"?: string[];
    "m.joined_member_count"?: number;
    "m.invited_member_count"?: number;
  };
  state?: { events?: MatrixEvent[] };
  timeline?: {
    events?: MatrixEvent[];
    limited?: boolean;
    prev_batch?: string;
  };
  ephemeral?: { events?: MatrixEvent[] };
  unread_notifications?: {
    notification_count?: number;
    highlight_count?: number;
  };
};

export type InvitedRoomSync = {
  invite_state?: { events?: MatrixEvent[] };
};

export type MatrixEvent = {
  type: string;
  event_id?: string;
  room_id?: string;
  sender?: string;
  state_key?: string;
  origin_server_ts?: number;
  redacts?: string;
  content?: Record<string, unknown>;
  unsigned?: {
    transaction_id?: string;
    redacted_because?: unknown;
    [k: string]: unknown;
  };
};

export type ServerSearchEvent = {
  rank?: number;
  result: MatrixEvent;
};

let txnSeq = 1;
export function nextTxnId(): string {
  return `hl_${Date.now()}_${txnSeq++}`;
}

export function parseMxcUrl(mxc: string): { server: string; mediaId: string } | null {
  if (!mxc || !mxc.startsWith("mxc://")) return null;
  const rest = mxc.slice("mxc://".length);
  const slash = rest.indexOf("/");
  if (slash <= 0 || slash >= rest.length - 1) return null;
  return {
    server: rest.slice(0, slash),
    mediaId: rest.slice(slash + 1),
  };
}

export function normalizeHomeserverInput(raw: string): string {
  let s = raw.trim();
  if (!s) return "https://matrix.org";
  // If user pasted a full MXID like @alice:example.org, extract server part
  if (s.startsWith("@") && s.includes(":")) {
    s = s.slice(s.indexOf(":") + 1);
  }
  if (!/^https?:\/\//i.test(s)) {
    s = `https://${s}`;
  }
  return s.replace(/\/+$/, "");
}

/**
 * Resolve `.well-known/matrix/client` if available so e.g. `matrix.org`
 * resolves to `https://matrix-client.matrix.org`.
 */
export async function discoverHomeserver(raw: string): Promise<string> {
  const candidate = normalizeHomeserverInput(raw);
  try {
    const res = await fetch(`${candidate}/.well-known/matrix/client`, {
      headers: { Accept: "application/json" },
    });
    if (res.ok) {
      const json = (await res.json()) as {
        "m.homeserver"?: { base_url?: string };
      };
      const base = json?.["m.homeserver"]?.base_url;
      if (typeof base === "string" && base.trim()) {
        return base.trim().replace(/\/+$/, "");
      }
    }
  } catch {
    /* fall back to candidate directly */
  }
  return candidate;
}

const SYNC_FILTER = JSON.stringify({
  room: {
    state: { lazy_load_members: true },
    timeline: { limit: 35 },
  },
});

export class MatrixClient {
  readonly homeserver: string;
  readonly userId: string;
  readonly accessToken: string;
  readonly deviceId?: string;

  constructor(creds: MatrixCredentials) {
    this.homeserver = creds.homeserver.replace(/\/+$/, "");
    this.userId = creds.userId;
    this.accessToken = creds.accessToken;
    this.deviceId = creds.deviceId;
  }

  private async request<T>(
    method: string,
    path: string,
    body?: unknown,
    signal?: AbortSignal,
  ): Promise<T> {
    const url = `${this.homeserver}${path}`;
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.accessToken}`,
      Accept: "application/json",
    };
    let payload: string | undefined;
    if (body !== undefined) {
      headers["Content-Type"] = "application/json";
      payload = JSON.stringify(body);
    }
    const res = await fetch(url, {
      method,
      headers,
      body: payload,
      signal,
    });
    const text = await res.text();
    let json: Record<string, unknown> = {};
    if (text) {
      try {
        json = JSON.parse(text) as Record<string, unknown>;
      } catch {
        /* non-json error */
      }
    }
    if (!res.ok) {
      const msg =
        (typeof json.error === "string" && json.error) ||
        `HTTP ${res.status} on ${path}`;
      const code = typeof json.errcode === "string" ? json.errcode : undefined;
      throw new MatrixError(msg, res.status, code);
    }
    return json as T;
  }

  static async loginPassword(
    rawServer: string,
    user: string,
    password: string,
  ): Promise<MatrixCredentials> {
    const homeserver = await discoverHomeserver(rawServer);
    const res = await fetch(`${homeserver}/_matrix/client/v3/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        type: "m.login.password",
        identifier: {
          type: "m.id.user",
          user: user.trim(),
        },
        password,
        initial_device_display_name: "Hardline",
      }),
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      throw new MatrixError(
        (typeof data.error === "string" && data.error) ||
          `Sign-in failed (HTTP ${res.status})`,
        res.status,
        typeof data.errcode === "string" ? data.errcode : undefined,
      );
    }
    const accessToken = String(data.access_token ?? "");
    const userId = String(data.user_id ?? "");
    const deviceId = typeof data.device_id === "string" ? data.device_id : undefined;
    if (!accessToken || !userId) {
      throw new MatrixError("Homeserver returned incomplete login response", 500);
    }
    return { homeserver, userId, accessToken, deviceId };
  }

  static async loginWithToken(
    rawServer: string,
    accessToken: string,
  ): Promise<MatrixCredentials> {
    const homeserver = await discoverHomeserver(rawServer);
    const token = accessToken.trim();
    const res = await fetch(`${homeserver}/_matrix/client/v3/account/whoami`, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      },
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      throw new MatrixError(
        (typeof data.error === "string" && data.error) ||
          `Invalid access token (HTTP ${res.status})`,
        res.status,
        typeof data.errcode === "string" ? data.errcode : undefined,
      );
    }
    const userId = String(data.user_id ?? "");
    const deviceId = typeof data.device_id === "string" ? data.device_id : undefined;
    if (!userId) {
      throw new MatrixError("Could not identify account from token", 500);
    }
    return { homeserver, userId, accessToken: token, deviceId };
  }

  async logout(): Promise<void> {
    try {
      await this.request("POST", "/_matrix/client/v3/logout", {});
    } catch {
      /* ignore */
    }
  }

  async sync(
    since: string | null,
    timeoutMs: number,
    signal?: AbortSignal,
  ): Promise<SyncResponse> {
    const params = new URLSearchParams();
    params.set("filter", SYNC_FILTER);
    params.set("timeout", String(timeoutMs));
    if (since) params.set("since", since);
    else params.set("full_state", "false");
    return this.request<SyncResponse>(
      "GET",
      `/_matrix/client/v3/sync?${params.toString()}`,
      undefined,
      signal,
    );
  }

  async getRoomMessages(
    roomId: string,
    from: string,
    limit = 30,
  ): Promise<{ chunk: MatrixEvent[]; end?: string }> {
    const params = new URLSearchParams({
      from,
      dir: "b",
      limit: String(limit),
    });
    return this.request<{ chunk: MatrixEvent[]; end?: string }>(
      "GET",
      `/_matrix/client/v3/rooms/${encodeURIComponent(roomId)}/messages?${params.toString()}`,
    );
  }

  async sendText(
    roomId: string,
    body: string,
    txnId: string,
    formattedBody?: string,
    replyToEventId?: string,
  ): Promise<{ event_id: string }> {
    const content: Record<string, unknown> = {
      msgtype: "m.text",
      body,
    };
    if (formattedBody) {
      content.format = "org.matrix.custom.html";
      content.formatted_body = formattedBody;
    }
    if (replyToEventId) {
      content["m.relates_to"] = {
        "m.in_reply_to": { event_id: replyToEventId },
      };
    }
    return this.request<{ event_id: string }>(
      "PUT",
      `/_matrix/client/v3/rooms/${encodeURIComponent(roomId)}/send/m.room.message/${encodeURIComponent(txnId)}`,
      content,
    );
  }

  async editText(
    roomId: string,
    targetEventId: string,
    body: string,
    formattedBody?: string,
  ): Promise<{ event_id: string }> {
    const newContent: Record<string, unknown> = {
      msgtype: "m.text",
      body,
    };
    if (formattedBody) {
      newContent.format = "org.matrix.custom.html";
      newContent.formatted_body = formattedBody;
    }
    const content: Record<string, unknown> = {
      msgtype: "m.text",
      body: `* ${body}`,
      "m.new_content": newContent,
      "m.relates_to": {
        rel_type: "m.replace",
        event_id: targetEventId,
      },
    };
    if (formattedBody) {
      content.format = "org.matrix.custom.html";
      content.formatted_body = `* ${formattedBody}`;
    }
    return this.request<{ event_id: string }>(
      "PUT",
      `/_matrix/client/v3/rooms/${encodeURIComponent(roomId)}/send/m.room.message/${encodeURIComponent(nextTxnId())}`,
      content,
    );
  }

  async redactEvent(
    roomId: string,
    eventId: string,
    reason?: string,
  ): Promise<{ event_id: string }> {
    return this.request<{ event_id: string }>(
      "PUT",
      `/_matrix/client/v3/rooms/${encodeURIComponent(roomId)}/redact/${encodeURIComponent(eventId)}/${encodeURIComponent(nextTxnId())}`,
      reason ? { reason } : {},
    );
  }

  async sendReaction(
    roomId: string,
    eventId: string,
    key: string,
  ): Promise<{ event_id: string }> {
    return this.request<{ event_id: string }>(
      "PUT",
      `/_matrix/client/v3/rooms/${encodeURIComponent(roomId)}/send/m.reaction/${encodeURIComponent(nextTxnId())}`,
      {
        "m.relates_to": {
          rel_type: "m.annotation",
          event_id: eventId,
          key,
        },
      },
    );
  }

  async uploadMedia(
    bytes: Uint8Array,
    mimetype: string,
    filename: string,
  ): Promise<string> {
    const params = new URLSearchParams({ filename });
    const url = `${this.homeserver}/_matrix/media/v3/upload?${params.toString()}`;
    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        "Content-Type": mimetype || "application/octet-stream",
      },
      body: bytes,
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok || typeof data.content_uri !== "string") {
      throw new MatrixError(
        (typeof data.error === "string" && data.error) ||
          `Media upload failed (HTTP ${res.status})`,
        res.status,
      );
    }
    return data.content_uri;
  }

  async sendMediaMessage(
    roomId: string,
    opts: {
      msgtype: "m.image" | "m.file";
      mxcUrl: string;
      filename: string;
      mimetype: string;
      size: number;
      caption?: string;
      width?: number;
      height?: number;
      txnId: string;
    },
  ): Promise<{ event_id: string }> {
    const info: Record<string, unknown> = {
      mimetype: opts.mimetype,
      size: opts.size,
    };
    if (opts.width && opts.height) {
      info.w = opts.width;
      info.h = opts.height;
    }
    const content: Record<string, unknown> = {
      msgtype: opts.msgtype,
      body: opts.caption?.trim() || opts.filename,
      filename: opts.filename,
      url: opts.mxcUrl,
      info,
    };
    return this.request<{ event_id: string }>(
      "PUT",
      `/_matrix/client/v3/rooms/${encodeURIComponent(roomId)}/send/m.room.message/${encodeURIComponent(opts.txnId)}`,
      content,
    );
  }

  /**
   * Download Matrix media using authenticated endpoints (Matrix 1.11+ MSC3916)
   * with automatic fallback to legacy `/_matrix/media/v3` endpoints.
   */
  async downloadMedia(
    mxcUrl: string,
    thumb?: { width: number; height: number; method?: "crop" | "scale" },
  ): Promise<{ bytes: Uint8Array; mimetype: string }> {
    const parsed = parseMxcUrl(mxcUrl);
    if (!parsed) throw new MatrixError("Invalid mxc URL", 400);
    const srv = encodeURIComponent(parsed.server);
    const id = encodeURIComponent(parsed.mediaId);
    const qs = thumb
      ? `?width=${thumb.width}&height=${thumb.height}&method=${thumb.method ?? "scale"}`
      : "";
    const kind = thumb ? "thumbnail" : "download";
    const candidates = [
      `${this.homeserver}/_matrix/client/v1/media/${kind}/${srv}/${id}${qs}`,
      `${this.homeserver}/_matrix/media/v3/${kind}/${srv}/${id}${qs}`,
    ];
    let lastStatus = 500;
    for (const url of candidates) {
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${this.accessToken}` },
      });
      if (res.ok) {
        const buf = await res.arrayBuffer();
        const mimetype = res.headers.get("content-type") || "application/octet-stream";
        return { bytes: new Uint8Array(buf), mimetype };
      }
      lastStatus = res.status;
      if (res.status !== 404 && res.status !== 400 && res.status !== 405) break;
    }
    throw new MatrixError(`Media download failed (HTTP ${lastStatus})`, lastStatus);
  }

  async sendTyping(roomId: string, typing: boolean, timeoutMs = 15000): Promise<void> {
    await this.request(
      "PUT",
      `/_matrix/client/v3/rooms/${encodeURIComponent(roomId)}/typing/${encodeURIComponent(this.userId)}`,
      typing ? { typing: true, timeout: timeoutMs } : { typing: false },
    );
  }

  async sendReadReceipt(roomId: string, eventId: string): Promise<void> {
    await this.request(
      "POST",
      `/_matrix/client/v3/rooms/${encodeURIComponent(roomId)}/receipt/m.read/${encodeURIComponent(eventId)}`,
      {},
    );
    await this.request(
      "POST",
      `/_matrix/client/v3/rooms/${encodeURIComponent(roomId)}/read_markers`,
      { "m.fully_read": eventId, "m.read": eventId },
    ).catch(() => undefined);
  }

  async setPresence(presence: PresenceState, statusMsg?: string): Promise<void> {
    const body: Record<string, unknown> = { presence };
    if (statusMsg !== undefined) body.status_msg = statusMsg;
    await this.request(
      "PUT",
      `/_matrix/client/v3/presence/${encodeURIComponent(this.userId)}/status`,
      body,
    );
  }

  async searchEvents(query: string, roomId?: string): Promise<ServerSearchEvent[]> {
    const roomEvents: Record<string, unknown> = {
      search_term: query,
      order_by: "recent",
      keys: ["content.body"],
      filter: roomId ? { limit: 30, rooms: [roomId] } : { limit: 30 },
    };
    const res = await this.request<{
      search_categories?: {
        room_events?: { results?: ServerSearchEvent[] };
      };
    }>("POST", "/_matrix/client/v3/search", {
      search_categories: { room_events: roomEvents },
    });
    return res.search_categories?.room_events?.results ?? [];
  }

  async joinRoom(roomIdOrAlias: string): Promise<{ room_id: string }> {
    return this.request<{ room_id: string }>(
      "POST",
      `/_matrix/client/v3/join/${encodeURIComponent(roomIdOrAlias.trim())}`,
      {},
    );
  }

  async leaveRoom(roomId: string): Promise<void> {
    await this.request(
      "POST",
      `/_matrix/client/v3/rooms/${encodeURIComponent(roomId)}/leave`,
      {},
    );
  }

  async createRoom(opts: {
    name?: string;
    topic?: string;
    isDirect?: boolean;
    invite?: string[];
  }): Promise<{ room_id: string }> {
    const body: Record<string, unknown> = {};
    if (opts.name) body.name = opts.name;
    if (opts.topic) body.topic = opts.topic;
    if (opts.isDirect) {
      body.is_direct = true;
      body.preset = "trusted_private_chat";
    } else {
      body.preset = "private_chat";
    }
    if (opts.invite && opts.invite.length > 0) {
      body.invite = opts.invite;
    }
    return this.request<{ room_id: string }>("POST", "/_matrix/client/v3/createRoom", body);
  }

  async getProfile(
    userId: string,
  ): Promise<{ displayname?: string; avatar_url?: string }> {
    return this.request<{ displayname?: string; avatar_url?: string }>(
      "GET",
      `/_matrix/client/v3/profile/${encodeURIComponent(userId)}`,
    );
  }
}
