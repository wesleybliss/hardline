import { expect, open, test } from "nsh/test";

const desktop = { width: 1280, height: 800, platform: "linux" } as const;

test("renders login screen with password, token, and demo modes", async () => {
  const app = await open("./App.tsx", desktop);
  await app.wait(100);
  expect(app.shows("id:login-screen")).toBe(true);
  expect(app.shows("id:login-homeserver")).toBe(true);
  expect(app.shows("id:login-username")).toBe(true);
  expect(app.shows("id:login-password")).toBe(true);
  expect(app.shows("id:login-demo-btn")).toBe(true);

  await app.press("id:login-mode-token");
  expect(app.shows("id:login-token")).toBe(true);
});

test("demo workspace shows layout, encrypted room, codeblock, typing, and read receipts", async () => {
  const app = await open("./App.tsx", desktop);
  await app.wait(100);
  await app.press("id:login-demo-btn");

  expect(app.shows("id:workspace-shell")).toBe(true);
  expect(app.shows("id:space-rail")).toBe(true);
  expect(app.shows("id:sidebar")).toBe(true);
  expect(app.shows("id:chat-view")).toBe(true);

  // Header & status indicators
  expect(app.shows("Studio Architecture")).toBe(true);
  expect(app.shows("id:encrypted-badge")).toBe(true);
  expect(app.shows("id:rail-unread-badge")).toBe(true);
  expect(app.shows("bob is typing…")).toBe(true);
  expect(app.shows("id:read-receipt-$ev_studio_1")).toBe(true);

  // Codeblock & inline image rendered in timeline
  expect(app.shows("id:codeblock")).toBe(true);
  expect(app.shows("id:message-image")).toBe(true);
});

test("composer formatting toolbar and sending formatted messages with codeblocks", async () => {
  const app = await open("./App.tsx", desktop);
  await app.wait(100);
  await app.press("id:login-demo-btn");

  // Formatting bar toggles via Aa button
  expect(app.shows("id:composer-format-bar")).toBe(false);
  await app.press("id:composer-format-toggle");
  expect(app.shows("id:composer-format-bar")).toBe(true);

  await app.type("id:composer-input", "hello");
  await app.press("id:fmt-bullets");
  expect(app.value("id:composer-input")).toBe("- hello");

  // Send a message containing a triple-backtick codeblock
  await app.type("id:composer-input", "Check this:\n```ts\nconst ok = true;\n```");
  await app.press("id:composer-send");

  expect(app.value("id:composer-input")).toBe("");
  expect(app.shows("const ok = true;")).toBe(true);
});

test("search works across both current chat and all chats", async () => {
  const app = await open("./App.tsx", desktop);
  await app.wait(100);
  await app.press("id:login-demo-btn");

  // Open search from header (scoped to current room: Studio Architecture)
  await app.press("id:header-search-btn");
  expect(app.shows("id:search-dialog")).toBe(true);

  // Search for a term only in another room (#matrix-clients) -> 0 hits in current chat
  await app.type("id:search-dialog-input", "benchmarks");
  await app.press("id:search-dialog-submit");
  await app.wait(100);
  expect(app.shows("No matching messages found.")).toBe(true);

  // Switch scope to All chats -> finds hit in #matrix-clients
  await app.press("id:search-scope-all");
  await app.wait(100);
  expect(app.shows("id:search-hit-$ev_mc_1")).toBe(true);

  // Clicking the hit navigates to #matrix-clients
  await app.press("id:search-hit-$ev_mc_1");
  expect(app.shows("id:search-dialog")).toBe(false);
  expect(app.shows("#matrix-clients")).toBe(true);
});

test("sidebar filters DMs, rooms, unread, and toggles room info panel", async () => {
  const app = await open("./App.tsx", desktop);
  await app.wait(100);
  await app.press("id:login-demo-btn");

  await app.press("id:filter-dms");
  expect(app.shows("id:room-row-!dm-charley:matrix.org")).toBe(true);
  expect(app.shows("id:room-row-!studio-arch:matrix.org")).toBe(false);

  await app.press("id:filter-rooms");
  expect(app.shows("id:room-row-!studio-arch:matrix.org")).toBe(true);
  expect(app.shows("id:room-row-!dm-charley:matrix.org")).toBe(false);

  await app.press("id:filter-unread");
  expect(app.shows("id:room-row-!dm-charley:matrix.org")).toBe(true);

  // Room info drawer
  expect(app.shows("id:room-info-panel")).toBe(false);
  await app.press("id:header-info-btn");
  expect(app.shows("id:room-info-panel")).toBe(true);
  expect(app.shows("Room info")).toBe(true);
});

test("composer state survives sending and list cells update reactions in place", async () => {
  const app = await open("./App.tsx", desktop);
  await app.wait(100);
  await app.press("id:login-demo-btn");

  // Open formatting bar to verify Composer instance is preserved across sends
  await app.press("id:composer-format-toggle");
  expect(app.shows("id:composer-format-bar")).toBe(true);

  await app.type("id:composer-input", "first message");
  await app.submit("id:composer-input");

  expect(app.value("id:composer-input")).toBe("");
  expect(app.shows("first message")).toBe(true);
  expect(app.shows("id:composer-format-bar")).toBe(true);

  // Formatting toolbar still works after sending without selectedRange
  await app.type("id:composer-input", "hello");
  await app.press("id:fmt-bullets");
  expect(app.value("id:composer-input")).toBe("- hello");

  // Reactions update inside the existing <List> without remounting Composer
  expect(app.shows("id:reaction-$ev_studio_2-👍 >> text:2")).toBe(true);
  await app.press("id:reaction-$ev_studio_2-👍");
  expect(app.shows("id:reaction-$ev_studio_2-👍 >> text:3")).toBe(true);
  expect(app.shows("id:composer-format-bar")).toBe(true);
});

test("composer survives live Matrix send, sync echo, read receipt, typing, and reply", async () => {
  const roomId = "!room1:matrix.test";
  let syncCalls = 0;

  const app = await open("./App.tsx", {
    ...desktop,
    clock: {},
    storage: {
      "com.gammagamma.hardline.session.v1": JSON.stringify({
        homeserver: "https://matrix.test",
        userId: "@me:matrix.test",
        accessToken: "tok_test",
        deviceId: "DEV1",
      }),
    },
    network: {
      "GET https://matrix.test/_matrix/client/v3/profile/*": {
        status: 200,
        body: { displayname: "Me" },
      },
      "GET https://matrix.test/_matrix/client/v3/sync*": () => {
        syncCalls++;
        if (syncCalls === 1) {
          return {
            status: 200,
            body: {
              next_batch: "batch_1",
              rooms: {
                join: {
                  [roomId]: {
                    state: {
                      events: [
                        {
                          type: "m.room.name",
                          state_key: "",
                          event_id: "$st_name",
                          content: { name: "Test Room" },
                        },
                        {
                          type: "m.room.member",
                          state_key: "@me:matrix.test",
                          event_id: "$st_me",
                          content: { membership: "join", displayname: "Me" },
                        },
                        {
                          type: "m.room.member",
                          state_key: "@alice:matrix.test",
                          event_id: "$st_alice",
                          content: { membership: "join", displayname: "Alice" },
                        },
                      ],
                    },
                    timeline: {
                      events: [
                        {
                          type: "m.room.message",
                          event_id: "$init_1",
                          sender: "@alice:matrix.test",
                          origin_server_ts: 1700000000000,
                          content: { msgtype: "m.text", body: "Hello from Alice" },
                        },
                      ],
                    },
                  },
                },
              },
            },
          };
        }
        if (syncCalls === 2) {
          return {
            status: 200,
            delay: 2000,
            body: {
              next_batch: "batch_2",
              rooms: {
                join: {
                  [roomId]: {
                    timeline: {
                      events: [
                        {
                          type: "m.room.message",
                          event_id: "$sent_1",
                          sender: "@me:matrix.test",
                          origin_server_ts: 1700000005000,
                          content: { msgtype: "m.text", body: "Ping from me" },
                        },
                        {
                          type: "m.room.message",
                          event_id: "$reply_1",
                          sender: "@alice:matrix.test",
                          origin_server_ts: 1700000010000,
                          content: { msgtype: "m.text", body: "Reply from Alice" },
                        },
                      ],
                    },
                    ephemeral: {
                      events: [
                        {
                          type: "m.typing",
                          content: { user_ids: ["@alice:matrix.test"] },
                        },
                        {
                          type: "m.receipt",
                          content: {
                            $sent_1: {
                              "m.read": {
                                "@alice:matrix.test": { ts: 1700000006000 },
                              },
                            },
                          },
                        },
                      ],
                    },
                  },
                },
              },
            },
          };
        }
        return {
          status: 200,
          delay: 60000,
          body: { next_batch: "batch_2" },
        };
      },
      "PUT https://matrix.test/_matrix/client/v3/rooms/*/send/m.room.message/*": {
        status: 200,
        body: { event_id: "$sent_1" },
      },
      "PUT https://matrix.test/_matrix/client/v3/rooms/*/typing/*": {
        status: 200,
        body: {},
      },
      "POST https://matrix.test/_matrix/client/v3/rooms/*/receipt/m.read/*": {
        status: 200,
        body: {},
      },
      "POST https://matrix.test/_matrix/client/v3/rooms/*/read_markers": {
        status: 200,
        body: {},
      },
    },
  });

  await app.waitFor("Hello from Alice");

  // Open formatting bar so we can assert Composer is not remounted
  await app.press("id:composer-format-toggle");
  expect(app.shows("id:composer-format-bar")).toBe(true);

  await app.type("id:composer-input", "Ping from me");
  await app.submit("id:composer-input");
  expect(app.value("id:composer-input")).toBe("");
  expect(app.shows("Ping from me")).toBe(true);

  // Start typing next message while server sync arrives with echo, receipt, typing, and reply
  await app.type("id:composer-input", "Follow up ");
  expect(app.value("id:composer-input")).toBe("Follow up ");

  await app.clock!.runFor(2100);

  expect(app.shows("Reply from Alice")).toBe(true);
  expect(app.shows("id:read-receipt-$sent_1")).toBe(true);
  expect(app.shows("Alice is typing…")).toBe(true);
  expect(app.shows("id:composer-format-bar")).toBe(true);
  expect(app.value("id:composer-input")).toBe("Follow up ");
  expect(app.count("text:Ping from me")).toBe(1);

  await app.type("id:composer-input", "after reply");
  expect(app.value("id:composer-input")).toBe("Follow up after reply");
});
