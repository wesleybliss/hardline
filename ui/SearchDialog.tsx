import { effect, Scroll, signal, Text, View } from "nsh";
import { Dialog, Input } from "nsh/base";
import {
  formatSidebarTime,
  roomDisplayName,
  userDisplayName,
  type Room,
  type SearchHit,
  type UserProfile,
} from "../matrix/types";
import { Icon } from "./Icons";
import type { ThemeColors } from "./theme";

export type SearchScope = "current" | "all";

export function SearchDialog(props: {
  open: () => boolean;
  initialScope: () => SearchScope;
  initialQuery: () => string;
  currentRoom: () => Room | null;
  users: () => Record<string, UserProfile>;
  selfId: () => string;
  colors: () => ThemeColors;
  onSearch: (query: string, roomId: string | null) => Promise<SearchHit[]>;
  onSelectHit: (roomId: string, eventId: string) => void;
  onClose: () => void;
}) {
  const colors = props.colors;
  const scope = signal<SearchScope>("current");
  const query = signal("");
  const loading = signal(false);
  const searched = signal(false);
  const results = signal<SearchHit[]>([]);
  const lastOpen = signal(false);
  let reqCounter = 0;

  const runSearch = async (q: string, sc: SearchScope) => {
    const trimmed = q.trim();
    if (!trimmed) {
      results.set([]);
      searched.set(false);
      return;
    }
    const seq = ++reqCounter;
    loading.set(true);
    searched.set(true);
    const roomId = sc === "current" ? props.currentRoom()?.id ?? null : null;
    try {
      const hits = await props.onSearch(trimmed, roomId);
      if (seq === reqCounter) {
        results.set(hits);
      }
    } finally {
      if (seq === reqCounter) loading.set(false);
    }
  };

  effect(() => {
    const isOpen = props.open();
    if (isOpen && !lastOpen()) {
      lastOpen.set(true);
      const sc: SearchScope =
        props.initialScope() === "current" && props.currentRoom()
          ? "current"
          : "all";
      scope.set(sc);
      const q = props.initialQuery();
      query.set(q);
      results.set([]);
      searched.set(false);
      if (q.trim()) {
        void runSearch(q, sc);
      }
    } else if (!isOpen && lastOpen()) {
      lastOpen.set(false);
    }
  });

  const switchScope = (next: SearchScope) => {
    if (next === "current" && !props.currentRoom()) return;
    scope.set(next);
    if (query().trim()) {
      void runSearch(query(), next);
    }
  };

  const currentRoomLabel = () => {
    const r = props.currentRoom();
    if (!r) return "Current chat";
    return roomDisplayName(r, props.users(), props.selfId());
  };

  return (
    <Dialog
      open={props.open()}
      closeOnEscape
      closeOnBackdropPress
      onOpenChange={({ open }) => {
        if (!open) props.onClose();
      }}
      backdropClass="bg-black/40"
      class="w-[560px] max-w-[92%] rounded-2xl border p-5 shadow-2xl"
      style={{
        backgroundColor: colors().surface,
        borderColor: colors().border,
      }}
      testID="search-dialog"
      accessibilityLabel="Search messages"
    >
      {/* Header + Scope toggle (Current chat vs All chats) */}
      <View class="flex-row items-center justify-between gap-2">
        <Text class="text-[16px] font-bold leading-6" style={{ color: colors().text }}>
          Search messages
        </Text>
        <View class="flex-row items-center gap-1 rounded-full p-0.5" style={{ backgroundColor: colors().subtle }}>
          {props.currentRoom() ? (
            <View
              role="button"
              onPress={() => switchScope("current")}
              class="rounded-full px-3 py-1"
              style={{
                backgroundColor:
                  scope() === "current" ? colors().primary : "transparent",
              }}
              testID="search-scope-current"
            >
              <Text
                class="text-[12px] font-medium leading-[18px]"
                style={{
                  color:
                    scope() === "current" ? colors().onPrimary : colors().text,
                }}
              >
                Current chat
              </Text>
            </View>
          ) : null}
          <View
            role="button"
            onPress={() => switchScope("all")}
            class="rounded-full px-3 py-1"
            style={{
              backgroundColor:
                scope() === "all" ? colors().primary : "transparent",
            }}
            testID="search-scope-all"
          >
            <Text
              class="text-[12px] font-medium leading-[18px]"
              style={{
                color: scope() === "all" ? colors().onPrimary : colors().text,
              }}
            >
              All chats
            </Text>
          </View>
        </View>
      </View>

      {/* Search bar */}
      <View class="mt-3 flex-row items-center gap-2">
        <View
          class="flex-1 flex-row items-center gap-2 rounded-xl border px-3 py-2"
          style={{
            backgroundColor: colors().sidebar,
            borderColor: colors().border,
          }}
        >
          <Icon name="search" size={15} color={() => colors().muted} />
          <Input
            autoFocus
            value={query()}
            onChange={({ value }) => {
              query.set(value);
              if (!value.trim()) {
                results.set([]);
                searched.set(false);
              }
            }}
            onSubmit={() => void runSearch(query(), scope())}
            placeholder={
              scope() === "current"
                ? `Search in ${currentRoomLabel()}…`
                : "Search across all rooms and DMs…"
            }
            class="min-w-0 flex-1 text-[14px] leading-[21px]"
            style={{ color: colors().text }}
            testID="search-dialog-input"
          />
        </View>
        <View
          role="button"
          onPress={() => void runSearch(query(), scope())}
          class="rounded-xl px-4 py-2.5"
          style={{ backgroundColor: colors().primary }}
          testID="search-dialog-submit"
        >
          <Text
            class="text-[13px] font-semibold leading-5"
            style={{ color: colors().onPrimary }}
          >
            Search
          </Text>
        </View>
      </View>

      {/* Results list */}
      <View class="mt-3">
        {loading() ? (
          <View class="py-8 items-center">
            <Text class="text-[13px] leading-5" style={{ color: colors().muted }}>
              Searching…
            </Text>
          </View>
        ) : searched() && results().length === 0 ? (
          <View class="py-8 items-center">
            <Text class="text-[13px] leading-5" style={{ color: colors().muted }}>
              No matching messages found.
            </Text>
          </View>
        ) : results().length > 0 ? (
          <Scroll class="max-h-[380px]" contentClass="gap-1.5" testID="search-results">
            <Each of={results()} key={(h) => `${h.roomId}:${h.eventId}`}>
              {(item) => {
                const h = item();
                return (
                  <View
                    role="button"
                    onPress={() => {
                      props.onSelectHit(h.roomId, h.eventId);
                      props.onClose();
                    }}
                    class="gap-1 rounded-xl border px-3.5 py-2.5 hover:bg-black/5"
                    style={{
                      backgroundColor: colors().sidebar,
                      borderColor: colors().border,
                    }}
                    testID={`search-hit-${h.eventId}`}
                  >
                    <View class="flex-row items-center justify-between gap-2">
                      <View class="flex-row items-center gap-2">
                        <Text
                          class="text-[13px] font-semibold leading-5"
                          style={{ color: colors().text }}
                        >
                          {userDisplayName(h.sender, props.users())}
                        </Text>
                        {scope() === "all" ? (
                          <View
                            class="rounded-full px-2 py-0.5"
                            style={{ backgroundColor: colors().subtle }}
                          >
                            <Text
                              class="text-[11px] font-medium leading-4"
                              style={{ color: colors().muted }}
                            >
                              {h.roomName}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                      <Text class="text-[11px] leading-4" style={{ color: colors().muted }}>
                        {formatSidebarTime(h.ts)}
                      </Text>
                    </View>
                    <Text
                      class="text-[13px] leading-5"
                      style={{ color: colors().text, numberOfLines: 3 }}
                    >
                      {h.body}
                    </Text>
                  </View>
                );
              }}
            </Each>
          </Scroll>
        ) : (
          <View class="py-6 items-center">
            <Text class="text-[12.5px] leading-[19px]" style={{ color: colors().muted }}>
              Press Enter to search messages locally and on your homeserver.
            </Text>
          </View>
        )}
      </View>
    </Dialog>
  );
}
