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
