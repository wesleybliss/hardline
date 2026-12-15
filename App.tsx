import {
  computed,
  effect,
  mount,
  setTheme,
  signal,
  Storage,
  Text,
  View,
} from "nsh";
import { ResizablePanel, ResizablePanelGroup } from "nsh/base";
import { windowState, windows } from "nsh/desktop";
import {
  appUpdate,
  applyUpdate,
  checkNow,
  startUpdater,
  updateCheck,
  updateCheckToast,
} from "./appUpdater";
import { MatrixSession } from "./matrix/session";
import { MatrixStore } from "./matrix/store";
import type { ChatMessage, Room } from "./matrix/types";
import { createAppPaths } from "./paths";
import { ChatView } from "./ui/ChatView";
import { LoginScreen } from "./ui/LoginScreen";
import { NewRoomDialog } from "./ui/NewRoomDialog";
import {
  stageDroppedUris,
  stagePastedFiles,
  stagePickedFiles,
  type PendingAttachment,
} from "./ui/pendingFiles";
import { RoomInfoPanel } from "./ui/RoomInfoPanel";
import { SearchDialog, type SearchScope } from "./ui/SearchDialog";
import { Sidebar } from "./ui/Sidebar";
import { SpaceRail } from "./ui/SpaceRail";
import { resolveTheme } from "./ui/theme";
import { UpdateConfirmDialog } from "./ui/UpdateConfirmDialog";

const THEME_KEY = "com.gammagamma.hardline.theme.v1";
const WINDOW_SIZE_KEY = "com.gammagamma.hardline.windowSize.v1";
const DEFAULT_WINDOW_SIZE = { width: 1000, height: 875 };

// Avoid Fedora's Roboto/Adwaita Sans HintStyle::Slight top-bar dropout at 14px in GTK4 GSK
setTheme({
  cssVars: {
    theme: {
      "font-sans": "Noto Sans, Cantarell, Liberation Sans, sans-serif",
    },
  },
});

function App() {
  const paths = createAppPaths();
  const store = new MatrixStore();
  const session = new MatrixSession(store, paths);

  const bootChecked = signal(false);
  const dark = signal(false);
  const sidebarWidth = signal(280);
  const infoOpen = signal(false);
  const newRoomOpen = signal(false);

  const searchOpen = signal(false);
  const searchScope = signal<SearchScope>("current");
  const searchInitQuery = signal("");

  const drafts = signal<Record<string, string>>({});
  const pending = signal<PendingAttachment[]>([]);
  const replyTo = signal<ChatMessage | null>(null);
  const activeRoomTracker = signal<string | null>(null);
  const toastVisible = signal<string | null>(null);
  const updateConfirmOpen = signal(false);

  void paths.ensureConfigDir().catch(() => undefined);
  void paths.ensureCacheDir().catch(() => undefined);
  startUpdater();

  // Restore saved theme & Matrix session
  void (async () => {
    try {
      const savedTheme = await Storage.getItem(THEME_KEY);
      if (savedTheme === "dark") dark.set(true);
    } catch {
      /* ignore */
    }
    try {
      await session.restoreSavedSession();
    } finally {
      bootChecked.set(true);
    }
  })();

  // Restore the last window size (or the default), and remember later resizes.
  void (async () => {
    try {
      let size = DEFAULT_WINDOW_SIZE;
      const saved = await Storage.getItem(WINDOW_SIZE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<typeof DEFAULT_WINDOW_SIZE>;
        if (
          Number.isFinite(parsed.width) &&
          Number.isFinite(parsed.height) &&
          parsed.width! > 0 &&
          parsed.height! > 0
        ) {
          size = {
            width: Math.round(parsed.width!),
            height: Math.round(parsed.height!),
          };
        }
      }
      const main = windows().find((w) => w.main) ?? windows()[0];
      if (!main) return;
      main.setBounds({ size });
      main.on("boundsChange", ({ bounds }) => {
        const next = {
          width: Math.round(bounds.size.width),
          height: Math.round(bounds.size.height),
        };
        if (next.width <= 0 || next.height <= 0) return;
        void Storage.setItem(WINDOW_SIZE_KEY, JSON.stringify(next)).catch(
          () => undefined,
        );
      });
    } catch {
      /* web / headless / unavailable */
    }
  })();

  const toggleDark = () => {
    const next = !dark();
    dark.set(next);
    void Storage.setItem(THEME_KEY, next ? "dark" : "light").catch(() => undefined);
  };

  const colors = computed(() => resolveTheme(dark()));
  const st = () => store.state();
  const signedIn = computed(
    () => st().isDemo || (st().selfId.length > 0 && st().connection !== "disconnected"),
  );

  const allRooms = computed(() => Object.values(st().rooms));

  const spaces = computed(() =>
    allRooms()
      .filter((r) => r.isSpace && r.membership === "join")
      .sort((a, b) => a.name.localeCompare(b.name)),
  );

  const activeSpace = computed<Room | null>(() => {
    const id = st().activeSpaceId;
    if (!id) return null;
    return st().rooms[id] ?? null;
  });

  const visibleRooms = computed(() => {
    const sp = activeSpace();
    const childSet = sp ? new Set(sp.spaceChildren) : null;
    return allRooms().filter((r) => {
      if (r.isSpace || r.membership !== "join") return false;
      if (childSet && !childSet.has(r.id)) return false;
      return true;
    });
  });

  const invites = computed(() =>
    allRooms().filter((r) => !r.isSpace && r.membership === "invite"),
  );

  const totalUnread = computed(() =>
    allRooms()
      .filter((r) => !r.isSpace && r.membership === "join")
      .reduce((acc, r) => acc + (r.unreadCount > 0 ? 1 : 0), 0),
  );

  const selectedRoomId = computed(() => st().selectedRoomId);

  const selectedRoom = computed<Room | null>(() => {
    const id = selectedRoomId();
    return id ? st().rooms[id] ?? null : null;
  });

  const currentDraft = computed(() => {
    const id = selectedRoomId();
    return id ? drafts()[id] ?? "" : "";
  });

  const setCurrentDraft = (text: string) => {
    const id = selectedRoomId();
    if (!id) return;
    drafts.update((prev) => ({ ...prev, [id]: text }));
    if (text.trim().length > 0) {
      session.notifyTyping(id);
    } else {
      session.notifyTypingStopped(id);
    }
  };

  // Toast how a manual "Check for updates" went.
  effect(() => {
    const result = updateCheck();
    if (!result) return;
    updateCheck.set(null);
    const text = updateCheckToast(result, appUpdate()?.version);
    toastVisible.set(text);
    setTimeout(() => {
      if (toastVisible() === text) toastVisible.set(null);
    }, 2500);
  });

  // Clear pending attachments / reply target when switching rooms,
  // show toasts, and send read receipts when viewing the latest message.
  effect(() => {
    const cur = st();
    if (cur.toast) {
      const msg = cur.toast;
      toastVisible.set(msg);
      store.clearToast();
      setTimeout(() => {
        if (toastVisible() === msg) toastVisible.set(null);
      }, 2600);
    }

    if (activeRoomTracker() !== cur.selectedRoomId) {
      activeRoomTracker.set(cur.selectedRoomId);
      pending.set([]);
      replyTo.set(null);
    }

    const room = selectedRoom();
    const focused = windowState()?.focused ?? true;
    if (room && focused && room.messages.length > 0) {
      const latest = room.messages[room.messages.length - 1]!;
      if (latest.id && !latest.id.startsWith("local:")) {
        session.markRead(room.id, latest.id);
      }
    }
  });

  const openSearch = (scope: SearchScope, initialQuery = "") => {
    searchScope.set(scope);
    searchInitQuery.set(initialQuery);
    searchOpen.set(true);
  };

  const sendNow = () => {
    const room = selectedRoom();
    if (!room) return;
    const text = currentDraft();
    const atts = pending();
    const rt = replyTo();
    if (!text.trim() && atts.length === 0) return;
    drafts.update((prev) => ({ ...prev, [room.id]: "" }));
    pending.set([]);
    replyTo.set(null);
    void session.sendMessage(room.id, text, atts, rt?.id);
  };

  return (
    <View
      class="relative flex-1"
      style={{
        backgroundColor: colors().background,
        paddingBottom: "env(keyboard-inset-height)",
      }}
      testID="hardline-root"
    >
      {!bootChecked() ? (
        <View
          class="flex-1 items-center justify-center"
          style={{ backgroundColor: colors().sidebar }}
        >
          <Text class="text-[14px] leading-[21px]" style={{ color: colors().muted }}>
            Starting Hardline…
          </Text>
        </View>
      ) : !signedIn() ? (
        <LoginScreen
          colors={colors}
          dark={() => dark()}
          onToggleDark={toggleDark}
          onLoginPassword={(hs, user, pass) =>
            session.loginWithPassword(hs, user, pass)
          }
          onLoginToken={(hs, tok) => session.loginWithToken(hs, tok)}
          onEnterDemo={() => session.enterDemoMode()}
        />
      ) : (
        <View class="flex-1 flex-row" testID="workspace-shell">
          <SpaceRail
            spaces={spaces}
            activeSpaceId={() => st().activeSpaceId}
            totalUnread={totalUnread}
            connection={() => st().connection}
            statusDetail={() => st().statusDetail}
            dark={() => dark()}
            colors={colors}
            onSelectSpace={(id) => store.selectSpace(id)}
            onOpenNewRoom={() => newRoomOpen.set(true)}
            onToggleDark={toggleDark}
            onSignOut={() => void session.signOut()}
          />

          <ResizablePanelGroup
            axis="horizontal"
            class="flex-1"
            handleClass="w-px"
            handleStyle={{ backgroundColor: colors().border }}
            handleAccessibilityLabel="Resize conversation sidebar"
          >
            <ResizablePanel
              size={sidebarWidth()}
              minSize={220}
              maxSize={420}
              fixed
              onResize={({ size }) => sidebarWidth.set(size)}
              style={{ backgroundColor: colors().sidebar }}
            >
              <Sidebar
                rooms={visibleRooms}
                invites={invites}
                users={() => st().users}
                selfId={() => st().selfId}
                selfPresence={() => st().selfPresence}
                selfStatusMsg={() => st().selfStatusMsg}
                selectedRoomId={() => st().selectedRoomId}
                activeSpaceName={() => activeSpace()?.name || null}
                colors={colors}
                onSelectRoom={(id) => store.selectRoom(id)}
                onSearchAllChats={(q) => openSearch("all", q)}
                onAcceptInvite={(id) => void session.joinRoom(id)}
                onDeclineInvite={(id) => void session.leaveRoom(id)}
                onSetPresence={(p, msg) => void session.setPresence(p, msg)}
                onSignOut={() => void session.signOut()}
                onCheckUpdates={() => {
                  toastVisible.set("Checking for updates…");
                  setTimeout(() => {
                    if (toastVisible() === "Checking for updates…") {
                      toastVisible.set(null);
                    }
                  }, 2500);
                  void checkNow(true);
                }}
                onRequestUpdate={() => updateConfirmOpen.set(true)}
                appUpdate={() => appUpdate()}
                resolveMedia={(mxc, thumb) => session.resolveMediaUrl(mxc, thumb)}
              />
            </ResizablePanel>

            <ResizablePanel class="min-w-0 flex-1">
              <View class="min-w-0 flex-1 flex-row">
                <ChatView
                  room={selectedRoom}
                  users={() => st().users}
                  selfId={() => st().selfId}
                  draft={currentDraft}
                  pending={() => pending()}
                  replyTo={() => replyTo()}
                  infoOpen={() => infoOpen()}
                  colors={colors}
                  onDraftChange={setCurrentDraft}
                  onSend={sendNow}
                  onRemovePending={(id) =>
                    pending.update((list) => list.filter((x) => x.id !== id))
                  }
                  onPickFiles={(picked) => {
                    void stagePickedFiles(paths, pending(), picked).then((res) => {
                      pending.set(res.next);
                      if (res.skipped > 0) {
                        store.toast(
                          `${res.skipped} file${res.skipped === 1 ? "" : "s"} skipped (max 8 MB)`,
                        );
                      }
                    });
                  }}
                  onFileDrop={(uris) => {
                    void stageDroppedUris(paths, pending(), uris).then((res) => {
                      pending.set(res.next);
                      if (res.skipped > 0) {
                        store.toast(
                          `${res.skipped} dropped file${res.skipped === 1 ? "" : "s"} could not be attached`,
                        );
                      }
                    });
                  }}
                  onPasteFiles={(files, uris) => {
                    void stagePastedFiles(paths, pending(), files, uris).then(
                      (res) => {
                        pending.set(res.next);
                        if (res.skipped > 0) {
                          store.toast("Could not attach pasted item (max 8 MB)");
                        }
                      },
                    );
                  }}
                  onReply={(msg) => replyTo.set(msg)}
                  onReact={(eventId, key) => {
                    const r = selectedRoom();
                    if (r) void session.toggleReaction(r.id, eventId, key);
                  }}
                  onEdit={(eventId, nextBody) => {
                    const r = selectedRoom();
                    if (r) void session.editMessage(r.id, eventId, nextBody);
                  }}
                  onDelete={(eventId) => {
                    const r = selectedRoom();
                    if (r) void session.deleteMessage(r.id, eventId);
                  }}
                  onLoadOlder={() => {
                    const r = selectedRoom();
                    if (r) void session.loadOlderMessages(r.id);
                  }}
                  onOpenSearchCurrent={() => openSearch("current", "")}
                  onOpenSearchAll={() => openSearch("all", "")}
                  onToggleInfo={() => infoOpen.set(!infoOpen())}
                  onMarkRead={() => {
                    const r = selectedRoom();
                    if (!r) return;
                    const latest = r.messages[r.messages.length - 1];
                    if (latest) session.markRead(r.id, latest.id);
                    else store.clearRoomUnread(r.id);
                    store.toast("Marked as read");
                  }}
                  onLeaveRoom={() => {
                    const r = selectedRoom();
                    if (r) void session.leaveRoom(r.id);
                  }}
                  onCopyToast={(msg) => store.toast(msg)}
                  resolveMedia={(mxc, thumb) => session.resolveMediaUrl(mxc, thumb)}
                  downloadRaw={(mxc) => session.downloadRawMedia(mxc)}
                />

                {infoOpen() && selectedRoom() ? (
                  <RoomInfoPanel
                    room={selectedRoom}
                    users={() => st().users}
                    selfId={() => st().selfId}
                    colors={colors}
                    onClose={() => infoOpen.set(false)}
                    resolveMedia={(mxc, thumb) =>
                      session.resolveMediaUrl(mxc, thumb)
                    }
                  />
                ) : null}
              </View>
            </ResizablePanel>
          </ResizablePanelGroup>

          <SearchDialog
            open={() => searchOpen()}
            initialScope={() => searchScope()}
            initialQuery={() => searchInitQuery()}
            currentRoom={selectedRoom}
            users={() => st().users}
            selfId={() => st().selfId}
            colors={colors}
            onSearch={(q, rid) => session.search(q, rid)}
            onSelectHit={(rid) => {
              store.selectSpace(null);
              store.selectRoom(rid);
            }}
            onClose={() => searchOpen.set(false)}
          />

          <NewRoomDialog
            open={() => newRoomOpen()}
            colors={colors}
            onJoin={async (alias) => {
              await session.joinRoom(alias);
            }}
            onStartDm={async (uid) => {
              await session.createRoom({ isDirect: true, invite: [uid] });
            }}
            onCreateRoom={async (name, topic) => {
              await session.createRoom({ name, topic: topic || undefined });
            }}
            onClose={() => newRoomOpen.set(false)}
          />

          <UpdateConfirmDialog
            open={() => updateConfirmOpen()}
            version={() => appUpdate()?.version ?? ""}
            colors={colors}
            onCancel={() => updateConfirmOpen.set(false)}
            onConfirm={() => {
              updateConfirmOpen.set(false);
              void applyUpdate();
            }}
          />
        </View>
      )}

      {/* Toast notification */}
      {toastVisible() ? (
        <View
          class="absolute bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full px-4 py-2 shadow-lg"
          style={{ backgroundColor: colors().primary }}
          testID="toast"
        >
          <Text
            class="text-[12.5px] font-medium leading-[19px]"
            style={{ color: colors().onPrimary }}
          >
            {toastVisible()!}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

mount(App);
