import type { AppState } from "./store";
import type { Room, UserProfile } from "./types";

/**
 * Built-in SVG data URL for the demo loft architecture photo so offline demo mode
 * renders a crisp, self-contained inline image preview matching our design guide.
 */
const DEMO_LOFT_IMAGE =
  "data:image/svg+xml;base64," +
  btoa(
    `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#e5e7eb"/>
          <stop offset="100%" stop-color="#f3f4f6"/>
        </linearGradient>
        <linearGradient id="floor" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#d6d3d1"/>
          <stop offset="100%" stop-color="#a8a29e"/>
        </linearGradient>
      </defs>
      <rect width="640" height="360" fill="url(#sky)"/>
      <rect x="44" y="36" width="380" height="205" fill="#ffffff" stroke="#18181b" stroke-width="3"/>
      <line x1="170" y1="36" x2="170" y2="241" stroke="#18181b" stroke-width="2.5"/>
      <line x1="296" y1="36" x2="296" y2="241" stroke="#18181b" stroke-width="2.5"/>
      <line x1="44" y1="138" x2="424" y2="138" stroke="#18181b" stroke-width="2"/>
      <polygon points="0,241 640,241 640,360 0,360" fill="url(#floor)"/>
      <polygon points="44,241 424,241 520,360 120,360" fill="#ffffff" opacity="0.45"/>
      <rect x="470" y="70" width="120" height="171" fill="#e7e5e4" stroke="#78716c" stroke-width="1.5"/>
      <rect x="486" y="88" width="88" height="14" fill="#d6d3d1"/>
      <rect x="486" y="112" width="88" height="14" fill="#d6d3d1"/>
      <rect x="486" y="136" width="88" height="14" fill="#d6d3d1"/>
      <rect x="486" y="160" width="88" height="14" fill="#d6d3d1"/>
      <rect x="486" y="184" width="88" height="14" fill="#d6d3d1"/>
      <text x="60" y="328" font-family="sans-serif" font-size="14" fill="#44403c">North-side studio loft · concrete &amp; acoustic panels</text>
    </svg>`,
  );

export function createDemoState(): AppState {
  const now = Date.now();
  const min = 60 * 1000;
  const hour = 60 * min;

  const selfId = "@you:matrix.org";
  const users: Record<string, UserProfile> = {
    [selfId]: {
      id: selfId,
      displayName: "You",
      presence: "online",
      statusMsg: "Building in NSH",
    },
    "@bob:matrix.org": {
      id: "@bob:matrix.org",
      displayName: "bob",
      presence: "online",
      statusMsg: "Verifying keys",
    },
    "@alice:matrix.org": {
      id: "@alice:matrix.org",
      displayName: "alice",
      presence: "unavailable",
      statusMsg: "In a design review",
    },
    "@charley:matrix.org": {
      id: "@charley:matrix.org",
      displayName: "charley",
      presence: "online",
      statusMsg: "Reviewing loft acoustics",
    },
  };

  const spaceDesign: Room = {
    id: "!space-design:matrix.org",
    name: "Design Studio",
    canonicalAlias: "#design-space:matrix.org",
    topic: "Architecture and design rooms",
    isDirect: false,
    isSpace: true,
    spaceChildren: ["!studio-arch:matrix.org", "!dm-alice:matrix.org"],
    isEncrypted: false,
    memberCount: 14,
    membership: "join",
    members: {},
    heroes: [],
    messages: [],
    prevBatch: null,
    hasMore: false,
    unreadCount: 0,
    highlightCount: 0,
    typingUserIds: [],
    receipts: {},
    userLastRead: {},
    lastActivityTs: now - 5 * min,
    lastPreview: "",
    lastSender: "",
  };

  const spaceEng: Room = {
    id: "!space-eng:matrix.org",
    name: "Engineering",
    canonicalAlias: "#eng-space:matrix.org",
    topic: "Matrix clients & protocol engineering",
    isDirect: false,
    isSpace: true,
    spaceChildren: ["!matrix-clients:matrix.org", "!dm-charley:matrix.org", "!dm-bob:matrix.org"],
    isEncrypted: false,
    memberCount: 28,
    membership: "join",
    members: {},
    heroes: [],
    messages: [],
    prevBatch: null,
    hasMore: false,
    unreadCount: 0,
    highlightCount: 0,
    typingUserIds: [],
    receipts: {},
    userLastRead: {},
    lastActivityTs: now - 10 * min,
    lastPreview: "",
    lastSender: "",
  };

  const studioRoom: Room = {
    id: "!studio-arch:matrix.org",
    name: "Studio Architecture",
    canonicalAlias: "#studio-arch:matrix.org",
    topic: "Minimalist concrete and glass studio loft planning",
    isDirect: false,
    isSpace: false,
    spaceChildren: [],
    isEncrypted: true,
    memberCount: 14,
    membership: "join",
    members: {
      [selfId]: { userId: selfId, displayName: "You", membership: "join" },
      "@charley:matrix.org": { userId: "@charley:matrix.org", displayName: "charley", membership: "join" },
      "@alice:matrix.org": { userId: "@alice:matrix.org", displayName: "alice", membership: "join" },
      "@bob:matrix.org": { userId: "@bob:matrix.org", displayName: "bob", membership: "join" },
    },
    heroes: ["@charley:matrix.org", "@alice:matrix.org"],
    messages: [
      {
        id: "$ev_studio_1",
        roomId: "!studio-arch:matrix.org",
        sender: selfId,
        ts: now - 18 * min,
        body: "Morning everyone — did the new loft photos come through cleanly?",
        msgtype: "m.text",
        reactions: [],
        status: "sent",
      },
      {
        id: "$ev_studio_2",
        roomId: "!studio-arch:matrix.org",
        sender: "@charley:matrix.org",
        ts: now - 15 * min,
        body: "Yep, north-side light looks great. We can set up the **acoustic panels** along the back wall.",
        msgtype: "m.image",
        attachment: {
          kind: "image",
          directUrl: DEMO_LOFT_IMAGE,
          filename: "studio-loft-north.png",
          mimetype: "image/svg+xml",
          width: 640,
          height: 360,
        },
        reactions: [
          {
            key: "👍",
            senders: ["@alice:matrix.org", "@bob:matrix.org"],
            mine: false,
          },
        ],
        status: "sent",
      },
      {
        id: "$ev_studio_3",
        roomId: "!studio-arch:matrix.org",
        sender: "@alice:matrix.org",
        ts: now - 9 * min,
        body: "Here is the quick lighting schedule config we used for the north windows:\n```json\n{\n  \"zone\": \"north-loft\",\n  \"kelvin\": 4200,\n  \"dimmer\": 0.72\n}\n```\nLet me know if `4200K` feels too cool.",
        msgtype: "m.text",
        reactions: [],
        status: "sent",
      },
    ],
    prevBatch: null,
    hasMore: false,
    unreadCount: 0,
    highlightCount: 0,
    typingUserIds: ["@bob:matrix.org"],
    receipts: {
      "$ev_studio_1": [
        { userId: "@charley:matrix.org", ts: now - 16 * min },
        { userId: "@alice:matrix.org", ts: now - 14 * min },
      ],
    },
    userLastRead: {
      "@charley:matrix.org": "$ev_studio_1",
      "@alice:matrix.org": "$ev_studio_1",
    },
    lastActivityTs: now - 9 * min,
    lastPreview: "bob: Uploaded architecture-notes.pdf",
    lastSender: "@alice:matrix.org",
  };

  const dmCharley: Room = {
    id: "!dm-charley:matrix.org",
    name: "",
    canonicalAlias: "",
    topic: "",
    isDirect: true,
    dmUserId: "@charley:matrix.org",
    isSpace: false,
    spaceChildren: [],
    isEncrypted: true,
    memberCount: 2,
    membership: "join",
    members: {
      [selfId]: { userId: selfId, displayName: "You", membership: "join" },
      "@charley:matrix.org": { userId: "@charley:matrix.org", displayName: "charley", membership: "join" },
    },
    heroes: ["@charley:matrix.org"],
    messages: [
      {
        id: "$ev_charley_1",
        roomId: "!dm-charley:matrix.org",
        sender: "@charley:matrix.org",
        ts: now - 3 * min,
        body: "Did you check the new Matrix spec? Authenticated media under `/_matrix/client/v1/media` is live everywhere now.",
        msgtype: "m.text",
        reactions: [],
        status: "sent",
      },
    ],
    prevBatch: null,
    hasMore: false,
    unreadCount: 1,
    highlightCount: 0,
    typingUserIds: [],
    receipts: {},
    userLastRead: {},
    lastActivityTs: now - 3 * min,
    lastPreview: "Did you check the new Matrix spec?",
    lastSender: "@charley:matrix.org",
  };

  const dmAlice: Room = {
    id: "!dm-alice:matrix.org",
    name: "",
    canonicalAlias: "",
    topic: "",
    isDirect: true,
    dmUserId: "@alice:matrix.org",
    isSpace: false,
    spaceChildren: [],
    isEncrypted: false,
    memberCount: 2,
    membership: "join",
    members: {
      [selfId]: { userId: selfId, displayName: "You", membership: "join" },
      "@alice:matrix.org": { userId: "@alice:matrix.org", displayName: "alice", membership: "join" },
    },
    heroes: ["@alice:matrix.org"],
    messages: [
      {
        id: "$ev_alice_1",
        roomId: "!dm-alice:matrix.org",
        sender: "@alice:matrix.org",
        ts: now - 30 * min,
        body: "Want to walk through the new layout at 2pm?",
        msgtype: "m.text",
        reactions: [],
        status: "sent",
      },
      {
        id: "$ev_alice_2",
        roomId: "!dm-alice:matrix.org",
        sender: selfId,
        ts: now - 12 * min,
        body: "Sounds good, let's sync at 2.",
        msgtype: "m.text",
        reactions: [{ key: "✅", senders: ["@alice:matrix.org"], mine: false }],
        status: "sent",
      },
    ],
    prevBatch: null,
    hasMore: false,
    unreadCount: 0,
    highlightCount: 0,
    typingUserIds: [],
    receipts: {
      "$ev_alice_2": [{ userId: "@alice:matrix.org", ts: now - 11 * min }],
    },
    userLastRead: { "@alice:matrix.org": "$ev_alice_2" },
    lastActivityTs: now - 12 * min,
    lastPreview: "Sounds good, let's sync at 2.",
    lastSender: selfId,
  };

  const matrixClients: Room = {
    id: "!matrix-clients:matrix.org",
    name: "#matrix-clients",
    canonicalAlias: "#matrix-clients:matrix.org",
    topic: "Building fast, minimal Matrix clients",
    isDirect: false,
    isSpace: false,
    spaceChildren: [],
    isEncrypted: false,
    memberCount: 142,
    membership: "join",
    members: {
      [selfId]: { userId: selfId, displayName: "You", membership: "join" },
      "@bob:matrix.org": { userId: "@bob:matrix.org", displayName: "bob", membership: "join" },
    },
    heroes: ["@bob:matrix.org"],
    messages: [
      {
        id: "$ev_mc_1",
        roomId: "!matrix-clients:matrix.org",
        sender: "@bob:matrix.org",
        ts: now - 2 * hour,
        body: "Sliding sync v4 benchmarks are live — cold start dropped under **120ms**.\n```ts\nconst sync = await client.sync(since, 30_000);\n```",
        msgtype: "m.text",
        reactions: [{ key: "🚀", senders: ["@charley:matrix.org"], mine: false }],
        status: "sent",
      },
    ],
    prevBatch: null,
    hasMore: false,
    unreadCount: 1,
    highlightCount: 0,
    typingUserIds: [],
    receipts: {},
    userLastRead: {},
    lastActivityTs: now - 2 * hour,
    lastPreview: "Sliding sync v4 benchmarks are live",
    lastSender: "@bob:matrix.org",
  };

  const dmBob: Room = {
    id: "!dm-bob:matrix.org",
    name: "",
    canonicalAlias: "",
    topic: "",
    isDirect: true,
    dmUserId: "@bob:matrix.org",
    isSpace: false,
    spaceChildren: [],
    isEncrypted: true,
    memberCount: 2,
    membership: "join",
    members: {
      [selfId]: { userId: selfId, displayName: "You", membership: "join" },
      "@bob:matrix.org": { userId: "@bob:matrix.org", displayName: "bob", membership: "join" },
    },
    heroes: ["@bob:matrix.org"],
    messages: [
      {
        id: "$ev_bob_1",
        roomId: "!dm-bob:matrix.org",
        sender: "@bob:matrix.org",
        ts: now - 26 * hour,
        body: "Key backup verified on Linux desktop",
        msgtype: "m.text",
        reactions: [],
        status: "sent",
      },
    ],
    prevBatch: null,
    hasMore: false,
    unreadCount: 0,
    highlightCount: 0,
    typingUserIds: [],
    receipts: {},
    userLastRead: {},
    lastActivityTs: now - 26 * hour,
    lastPreview: "Key backup verified on Linux desktop",
    lastSender: "@bob:matrix.org",
  };

  return {
    selfId,
    homeserver: "https://matrix-client.matrix.org",
    isDemo: true,
    connection: "online",
    statusDetail: "Demo workspace",
    selfPresence: "online",
    selfStatusMsg: "Building in NSH",
    rooms: {
      [spaceDesign.id]: spaceDesign,
      [spaceEng.id]: spaceEng,
      [studioRoom.id]: studioRoom,
      [dmCharley.id]: dmCharley,
      [dmAlice.id]: dmAlice,
      [matrixClients.id]: matrixClients,
      [dmBob.id]: dmBob,
    },
    users,
    directMap: {
      [dmCharley.id]: "@charley:matrix.org",
      [dmAlice.id]: "@alice:matrix.org",
      [dmBob.id]: "@bob:matrix.org",
    },
    selectedRoomId: studioRoom.id,
    activeSpaceId: null,
    toast: null,
  };
}
