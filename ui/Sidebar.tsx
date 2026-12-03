import { Scroll, signal, Text, View } from "nsh";
import { Input, Menu, MenuItem, MenuSeparator } from "nsh/base";
import type { AppUpdateState } from "../appUpdater";
import {
  formatSidebarTime,
  roomDisplayName,
  shortUserId,
  userDisplayName,
  type FilterTab,
  type PresenceState,
  type Room,
  type UserProfile,
} from "../matrix/types";
import { Icon } from "./Icons";
import { MatrixAvatar, presenceColor } from "./MatrixAvatar";
import type { ThemeColors } from "./theme";

const FILTER_TABS: Array<{ id: FilterTab; label: string }> = [
  { id: "all", label: "All" },
  { id: "dms", label: "DMs" },
  { id: "rooms", label: "Rooms" },
  { id: "unread", label: "Unread" },
];

export function Sidebar(props: {
  rooms: () => Room[];
  invites: () => Room[];
  users: () => Record<string, UserProfile>;
  selfId: () => string;
  selfPresence: () => PresenceState;
  selfStatusMsg: () => string;
  selectedRoomId: () => string | null;
  activeSpaceName: () => string | null;
  colors: () => ThemeColors;
  onSelectRoom: (roomId: string) => void;
  onSearchAllChats: (initialQuery: string) => void;
  onAcceptInvite: (roomId: string) => void;
  onDeclineInvite: (roomId: string) => void;
  onSetPresence: (presence: PresenceState, statusMsg?: string) => void;
  onSignOut: () => void;
  onCheckUpdates: () => void;
  onRequestUpdate: () => void;
  appUpdate: () => AppUpdateState | null;
  resolveMedia: (
    mxcUrl: string,
    thumb?: { width: number; height: number; method?: "crop" | "scale" },
  ) => Promise<string | null>;
}) {
  const colors = props.colors;
  const query = signal("");
  const activeTab = signal<FilterTab>("all");

  const selfUser = () => props.users()[props.selfId()];
  const selfName = () =>
    selfUser()?.displayName || shortUserId(props.selfId()) || "You";

  const up = () => props.appUpdate();
  const upWorking = () => {
    const p = up()?.phase;
    return p === "downloading" || p === "installing" || p === "restart";
  };
  const upTip = () => {
    const u = up();
    if (!u) return "";
    switch (u.phase) {
      case "available":
        return `Update to v${u.version}`;
      case "downloading":
        return "Downloading update…";
      case "installing":
        return "Installing update…";
      case "failed":
        return u.message ? `${u.message}. Click to try again` : "Update failed. Click to try again";
      case "restart":
        return "Restarting…";
    }
  };

  // Quick DM contacts row (like bob, alice, charley in output.png)
  const quickDms = () =>
    props
      .rooms()
      .filter((r) => r.isDirect && r.dmUserId)
      .sort((a, b) => b.lastActivityTs - a.lastActivityTs)
      .slice(0, 5);

  const filteredRooms = () => {
    const q = query().trim().toLowerCase();
    const tab = activeTab();
    const users = props.users();
    const selfId = props.selfId();

    return props
      .rooms()
      .filter((r) => {
        if (tab === "dms" && !r.isDirect) return false;
        if (tab === "rooms" && r.isDirect) return false;
        if (tab === "unread" && r.unreadCount === 0) return false;
        if (!q) return true;
        const name = roomDisplayName(r, users, selfId).toLowerCase();
        const alias = r.canonicalAlias.toLowerCase();
        const dmId = (r.dmUserId ?? "").toLowerCase();
        const preview = r.lastPreview.toLowerCase();
        return (
          name.includes(q) ||
          alias.includes(q) ||
          dmId.includes(q) ||
          preview.includes(q)
        );
      })
      .sort((a, b) => b.lastActivityTs - a.lastActivityTs);
  };

  const previewText = (r: Room): string => {
    const users = props.users();
    if (r.typingUserIds.length > 0) {
      const names = r.typingUserIds.map((id) => userDisplayName(id, users, r));
      return names.length === 1
        ? `${names[0]} is typing…`
        : `${names.length} people typing…`;
    }
    if (!r.lastPreview) return r.topic || "No messages yet";
    if (r.lastSender === props.selfId()) return `You: ${r.lastPreview}`;
    if (!r.isDirect && r.lastSender) {
      const who = userDisplayName(r.lastSender, users, r);
      if (r.lastPreview.startsWith(`${who}:`)) return r.lastPreview;
      return `${who}: ${r.lastPreview}`;
    }
    return r.lastPreview;
  };

  const avatarForRoom = (r: Room): string | undefined => {
    if (r.avatarUrl) return r.avatarUrl;
    if (r.isDirect && r.dmUserId) {
      return r.members[r.dmUserId]?.avatarUrl || props.users()[r.dmUserId]?.avatarUrl;
    }
    return undefined;
  };

  const presenceForRoom = (r: Room): PresenceState | undefined => {
    if (!r.isDirect || !r.dmUserId) return undefined;
    return props.users()[r.dmUserId]?.presence ?? "offline";
  };

  return (
    <View
      class="flex-1"
      style={{ backgroundColor: colors().sidebar }}
      testID="sidebar"
    >
      {/* Top search pill + user avatar menu */}
      <View class="flex-row items-center gap-2.5 px-3.5 pb-2.5 pt-3.5">
        <View
          class="flex-1 flex-row items-center gap-2 rounded-full border px-3 py-1.5"
          style={{
            backgroundColor: colors().surface,
            borderColor: colors().border,
          }}
        >
          <Icon name="search" size={14} color={() => colors().muted} />
          <Input
            value={query()}
            onChange={({ value }) => query.set(value)}
            onSubmit={() => {
              const q = query().trim();
              if (q) props.onSearchAllChats(q);
            }}
            placeholder="Search #rooms, @users…"
            class="min-w-0 flex-1 text-[13px] leading-5"
            style={{ color: colors().text }}
            testID="sidebar-search"
          />
          {query().length > 0 ? (
            <View
              role="button"
              onPress={() => query.set("")}
              class="rounded-full p-0.5 hover:bg-black/5"
            >
              <Icon name="x" size={12} color={() => colors().muted} />
            </View>
          ) : null}
        </View>

        <View class="items-center gap-1">
          {up() ? (
            <View
              role="button"
              accessibilityLabel={upTip()}
              tooltip={upTip()}
              onPress={() => {
                if (!upWorking()) props.onRequestUpdate();
              }}
              testID="update-tile"
              class="size-8 items-center justify-center rounded-lg hover:bg-black/5"
            >
              {upWorking() ? (
                <Text
                  class="text-[15px] font-semibold leading-none"
                  style={{ color: colors().link }}
                >
                  …
                </Text>
              ) : (
                <Icon
                  name="refreshCw"
                  size={15}
                  color={() =>
                    up()?.phase === "failed" ? colors().danger : colors().link
                  }
                />
              )}
            </View>
          ) : null}
          <Menu
            placement="bottom"
            align="end"
            offset={6}
            popupClass="min-w-[215px] rounded-xl border py-1.5 shadow-lg"
            popupStyle={{
              backgroundColor: colors().surface,
              borderColor: colors().border,
            }}
            trigger={
              <View
                role="button"
                tooltip={`${selfName()} (${props.selfPresence()})`}
                accessibilityLabel="Account and status"
                testID="self-status-menu"
              >
                <MatrixAvatar
                  name={selfName()}
                  mxcUrl={selfUser()?.avatarUrl}
                  size={34}
                  presence={props.selfPresence()}
                  showPresence
                  ringColor={colors().sidebar}
                  colors={colors}
                  resolveMedia={props.resolveMedia}
                />
              </View>
            }
          >
            <MenuItem disabled class="px-3 py-2">
              <View class="gap-0.5">
                <Text class="text-[13px] font-semibold leading-5" style={{ color: colors().text }}>
                  {selfName()}
                </Text>
                <Text
                  class="font-mono text-[11px] leading-4"
                  style={{ color: colors().muted, numberOfLines: 1 }}
                >
                  {props.selfId()}
                </Text>
              </View>
            </MenuItem>
            <MenuSeparator class="my-1 h-px" style={{ backgroundColor: colors().border }} />
            {(
              [
                { state: "online", label: "Online" },
                { state: "unavailable", label: "Away" },
                { state: "offline", label: "Appear offline" },
              ] as const
            ).map((item) => (
              <MenuItem
                class="px-3 py-1.5 hover:bg-black/5"
                onSelect={() => props.onSetPresence(item.state)}
              >
                <View class="flex-row items-center gap-2">
                  <View
                    class="size-2.5 rounded-full"
                    style={{ backgroundColor: presenceColor(item.state, colors()) }}
                  />
                  <Text class="flex-1 text-[13px] leading-5" style={{ color: colors().text }}>
                    {item.label}
                  </Text>
                  {props.selfPresence() === item.state ? (
                    <Icon name="check" size={13} color={() => colors().text} />
                  ) : null}
                </View>
              </MenuItem>
            ))}
            <MenuSeparator class="my-1 h-px" style={{ backgroundColor: colors().border }} />
            <MenuItem
              class="px-3 py-1.5 hover:bg-black/5"
              onSelect={() => props.onSearchAllChats("")}
            >
              <Text class="text-[13px] leading-5" style={{ color: colors().text }}>
                Search all chats…
              </Text>
            </MenuItem>
            <MenuItem
              class="px-3 py-1.5 hover:bg-black/5"
              onSelect={props.onCheckUpdates}
              accessibilityLabel="Check for updates"
            >
              <Text class="text-[13px] leading-5" style={{ color: colors().text }}>
                Check for updates
              </Text>
            </MenuItem>
            <MenuItem
              class="px-3 py-1.5 hover:bg-black/5"
              onSelect={props.onSignOut}
            >
              <Text class="text-[13px] leading-5" style={{ color: colors().danger }}>
                Sign out
              </Text>
            </MenuItem>
          </Menu>
        </View>
      </View>

      {/* Active space label if filtering by a Matrix Space */}
      {props.activeSpaceName() ? (
        <View class="px-4 pb-1.5">
          <Text
            class="text-[11px] font-semibold uppercase leading-4 tracking-wider"
            style={{ color: colors().muted }}
          >
            {props.activeSpaceName()!}
          </Text>
        </View>
      ) : null}

      {/* Quick Contacts / Direct Messages row (matches output.png) */}
      {quickDms().length > 0 && !query().trim() ? (
        <View class="flex-row items-center gap-3.5 px-4 pb-3 pt-1" testID="quick-contacts">
          <Each of={quickDms()} key={(r) => r.id}>
            {(item) => {
              const r = item();
              const name = roomDisplayName(r, props.users(), props.selfId());
              return (
                <View
                  role="button"
                  onPress={() => props.onSelectRoom(r.id)}
                  class="w-11 items-center gap-1"
                  tooltip={name}
                >
                  <MatrixAvatar
                    name={name}
                    mxcUrl={avatarForRoom(r)}
                    size={40}
                    presence={presenceForRoom(r)}
                    showPresence
                    ringColor={colors().sidebar}
                    colors={colors}
                    resolveMedia={props.resolveMedia}
                  />
                  <Text
                    class="text-[11px] leading-4"
                    style={{ color: colors().text, numberOfLines: 1 }}
                  >
                    {name}
                  </Text>
                </View>
              );
            }}
          </Each>
        </View>
      ) : null}

      {/* Filter pills: All / DMs / Rooms / Unread */}
      <View class="flex-row items-center gap-1.5 px-3.5 pb-2.5" testID="sidebar-filters">
        {FILTER_TABS.map((tab) => {
          const active = () => activeTab() === tab.id;
          return (
            <View
              role="button"
              onPress={() => activeTab.set(tab.id)}
              class="rounded-full px-3 py-1"
              style={{
                backgroundColor: active() ? colors().primary : colors().subtle,
              }}
              testID={`filter-${tab.id}`}
            >
              <Text
                class="text-[12px] font-medium leading-[18px]"
                style={{ color: active() ? colors().onPrimary : colors().text }}
              >
                {tab.label}
              </Text>
            </View>
          );
        })}
      </View>

      {/* Search all messages shortcut when typing in sidebar filter */}
      {query().trim().length > 0 ? (
        <View class="px-3.5 pb-2">
          <View
            role="button"
            onPress={() => props.onSearchAllChats(query().trim())}
            class="flex-row items-center gap-2 rounded-xl border px-3 py-2 hover:bg-black/5"
            style={{
              backgroundColor: colors().surface,
              borderColor: colors().border,
            }}
            testID="sidebar-search-all-trigger"
          >
            <Icon name="search" size={13} color={() => colors().text} />
            <Text
              class="flex-1 text-[12px] font-medium leading-[18px]"
              style={{ color: colors().text, numberOfLines: 1 }}
            >
              {`Search messages for "${query().trim()}"`}
            </Text>
          </View>
        </View>
      ) : null}

      <Scroll class="flex-1" contentClass="px-2 pb-4 gap-0.5" testID="room-list">
        {/* Pending Invites */}
        {props.invites().length > 0 ? (
          <View class="mb-2 gap-1 px-1.5">
            <Text
              class="px-1 text-[11px] font-semibold uppercase leading-4 tracking-wider"
              style={{ color: colors().muted }}
            >
              Invites
            </Text>
            <Each of={props.invites()} key={(inv) => inv.id}>
              {(item) => {
                const inv = item();
                const name = roomDisplayName(inv, props.users(), props.selfId());
                return (
                  <View
                    class="gap-2 rounded-xl border p-2.5"
                    style={{
                      backgroundColor: colors().surface,
                      borderColor: colors().border,
                    }}
                  >
                    <View class="flex-row items-center gap-2">
                      <MatrixAvatar
                        name={name}
                        mxcUrl={inv.avatarUrl}
                        size={30}
                        colors={colors}
                        resolveMedia={props.resolveMedia}
                      />
                      <View class="min-w-0 flex-1">
                        <Text
                          class="text-[13px] font-semibold leading-5"
                          style={{ color: colors().text, numberOfLines: 1 }}
                        >
                          {name}
                        </Text>
                        {inv.inviter ? (
                          <Text
                            class="text-[11px] leading-4"
                            style={{ color: colors().muted, numberOfLines: 1 }}
                          >
                            {`Invited by ${shortUserId(inv.inviter)}`}
                          </Text>
                        ) : null}
                      </View>
                    </View>
                    <View class="flex-row gap-2">
                      <View
                        role="button"
                        onPress={() => props.onAcceptInvite(inv.id)}
                        class="flex-1 items-center rounded-lg py-1"
                        style={{ backgroundColor: colors().primary }}
                      >
                        <Text
                          class="text-[12px] font-medium leading-[18px]"
                          style={{ color: colors().onPrimary }}
                        >
                          Accept
                        </Text>
                      </View>
                      <View
                        role="button"
                        onPress={() => props.onDeclineInvite(inv.id)}
                        class="flex-1 items-center rounded-lg border py-1"
                        style={{ borderColor: colors().border }}
                      >
                        <Text class="text-[12px] leading-[18px]" style={{ color: colors().muted }}>
                          Decline
                        </Text>
                      </View>
                    </View>
                  </View>
                );
              }}
            </Each>
          </View>
        ) : null}

        {/* Joined Rooms & DMs */}
        {filteredRooms().length === 0 ? (
          <View class="items-center justify-center px-4 py-12">
            <Text class="text-[13px] leading-5" style={{ color: colors().muted }}>
              {query().trim() ? "No matching rooms" : "No conversations yet"}
            </Text>
          </View>
        ) : (
          <Each of={filteredRooms()} key={(r) => r.id}>
            {(item) => {
              const r = item();
              const selected = () => props.selectedRoomId() === r.id;
              const title = roomDisplayName(r, props.users(), props.selfId());
              const typing = r.typingUserIds.length > 0;
              return (
                <View
                  role="button"
                  onPress={() => props.onSelectRoom(r.id)}
                  class="flex-row items-center gap-3 rounded-xl px-2.5 py-2.5"
                  style={{
                    backgroundColor: selected() ? colors().selected : "transparent",
                  }}
                  testID={`room-row-${r.id}`}
                >
                  <MatrixAvatar
                    name={title}
                    mxcUrl={avatarForRoom(r)}
                    size={40}
                    presence={presenceForRoom(r)}
                    showPresence={r.isDirect}
                    ringColor={selected() ? colors().selected : colors().sidebar}
                    colors={colors}
                    resolveMedia={props.resolveMedia}
                  />
                  <View class="min-w-0 flex-1 gap-0.5">
                    <View class="flex-row items-baseline justify-between gap-2">
                      <Text
                        class="min-w-0 flex-1 text-[13.5px] font-semibold leading-5"
                        style={{ color: colors().text, numberOfLines: 1 }}
                      >
                        {title}
                      </Text>
                      <Text class="text-[11px] leading-4" style={{ color: colors().muted }}>
                        {formatSidebarTime(r.lastActivityTs)}
                      </Text>
                    </View>
                    <View class="flex-row items-center justify-between gap-2">
                      <Text
                        class={`min-w-0 flex-1 text-[12.5px] leading-[19px] ${typing ? "italic" : ""}`}
                        style={{
                          color:
                            r.unreadCount > 0 || typing
                              ? colors().text
                              : colors().muted,
                          numberOfLines: 1,
                        }}
                      >
                        {previewText(r)}
                      </Text>
                      {r.unreadCount > 0 ? (
                        r.unreadCount > 1 ? (
                          <View
                            class="min-w-[18px] items-center justify-center rounded-full px-1.5 py-0.5"
                            style={{ backgroundColor: colors().primary }}
                          >
                            <Text
                              class="text-[10px] font-semibold leading-[14px]"
                              style={{ color: colors().onPrimary }}
                            >
                              {r.unreadCount > 99 ? "99+" : String(r.unreadCount)}
                            </Text>
                          </View>
                        ) : (
                          <View
                            class="size-2 rounded-full"
                            style={{ backgroundColor: colors().primary }}
                          />
                        )
                      ) : null}
                    </View>
                  </View>
                </View>
              );
            }}
          </Each>
        )}
      </Scroll>
    </View>
  );
}
