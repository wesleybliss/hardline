import { expect, test } from "nsh/test";
import { MatrixStore } from "./store";

test("applies Matrix sync with DMs, presence, typing, receipts, reactions, edits, and search", () => {
  const store = new MatrixStore();
  store.setSessionInfo("@me:example.org", "https://example.org", "syncing");

  store.applySync({
    next_batch: "s1",
    account_data: {
      events: [
        {
          type: "m.direct",
          content: { "@alice:example.org": ["!dm1:example.org"] },
        },
      ],
    },
    presence: {
      events: [
        {
          type: "m.presence",
          sender: "@alice:example.org",
          content: { presence: "online", status_msg: "At desk" },
        },
      ],
    },
    rooms: {
      join: {
        "!dm1:example.org": {
          summary: { "m.heroes": ["@alice:example.org"], "m.joined_member_count": 2 },
          state: {
            events: [
              {
                type: "m.room.member",
                state_key: "@alice:example.org",
                content: { membership: "join", displayname: "Alice" },
              },
              {
                type: "m.room.encryption",
                state_key: "",
                content: { algorithm: "m.megolm.v1.aes-sha2" },
              },
            ],
          },
          timeline: {
            events: [
              {
                type: "m.room.message",
                event_id: "$e1",
                sender: "@me:example.org",
                origin_server_ts: 1000,
                content: { msgtype: "m.text", body: "Hello Alice" },
              },
              {
                type: "m.room.message",
                event_id: "$e2",
                sender: "@me:example.org",
                origin_server_ts: 1100,
                content: {
                  msgtype: "m.text",
                  body: "* Hello Alice!",
                  "m.new_content": { msgtype: "m.text", body: "Hello Alice!" },
                  "m.relates_to": { rel_type: "m.replace", event_id: "$e1" },
                },
              },
              {
                type: "m.reaction",
                event_id: "$r1",
                sender: "@alice:example.org",
                origin_server_ts: 1200,
                content: {
                  "m.relates_to": {
                    rel_type: "m.annotation",
                    event_id: "$e1",
                    key: "👍",
                  },
                },
              },
            ],
          },
          ephemeral: {
            events: [
              {
                type: "m.typing",
                content: { user_ids: ["@alice:example.org", "@me:example.org"] },
              },
              {
                type: "m.receipt",
                content: {
                  $e1: {
                    "m.read": { "@alice:example.org": { ts: 1300 } },
                  },
                },
              },
            ],
          },
          unread_notifications: { notification_count: 2, highlight_count: 0 },
        },
      },
    },
  });

  const s = store.state();
  const room = s.rooms["!dm1:example.org"]!;
  expect(room.isDirect).toBe(true);
  expect(room.dmUserId).toBe("@alice:example.org");
  expect(room.isEncrypted).toBe(true);
  expect(s.users["@alice:example.org"]?.presence).toBe("online");
  expect(room.typingUserIds).toEqual(["@alice:example.org"]);
  expect(room.receipts["$e1"]?.length).toBe(1);
  expect(room.messages.length).toBe(1);
  expect(room.messages[0]!.body).toBe("Hello Alice!");
  expect(room.messages[0]!.edited).toBe(true);
  expect(room.messages[0]!.reactions[0]?.key).toBe("👍");

  // Search local
  expect(store.searchLocal("alice", "!dm1:example.org").length).toBe(1);
  expect(store.searchLocal("alice", null).length).toBe(1);
  expect(store.searchLocal("missing", null).length).toBe(0);
});
