import { Text, View } from "nsh";
import { initialsFor, type ConnectionStatus, type Room } from "../matrix/types";
import { Icon } from "./Icons";
import type { ThemeColors } from "./theme";

function connectionInfo(
  conn: ConnectionStatus,
  detail: string,
  colors: ThemeColors,
): { color: string; label: string } {
  switch (conn) {
    case "online":
      return { color: colors.success, label: detail || "Connected" };
    case "connecting":
    case "syncing":
    case "reconnecting":
      return { color: colors.warning, label: detail || "Syncing…" };
    default:
      return { color: colors.danger, label: detail || "Offline" };
  }
}

export function SpaceRail(props: {
  spaces: () => Room[];
  activeSpaceId: () => string | null;
  totalUnread: () => number;
  connection: () => ConnectionStatus;
  statusDetail: () => string;
  dark: () => boolean;
  colors: () => ThemeColors;
  onSelectSpace: (spaceId: string | null) => void;
  onOpenNewRoom: () => void;
  onToggleDark: () => void;
  onSignOut: () => void;
}) {
  const colors = props.colors;
  const conn = () => connectionInfo(props.connection(), props.statusDetail(), colors());

  return (
    <View
      class="w-[60px] items-center justify-between border-r py-3"
      style={{ backgroundColor: colors().rail, borderColor: colors().border }}
      testID="space-rail"
    >
      <View class="items-center gap-2.5">
        {/* All Chats button + unread badge (matches output.png top-left tile) */}
        <View class="relative">
          <View
            role="button"
            tooltip="All chats"
            accessibilityLabel="All chats"
            onPress={() => props.onSelectSpace(null)}
            class="size-10 items-center justify-center rounded-xl"
            style={{
              backgroundColor:
                props.activeSpaceId() === null ? colors().primary : colors().subtle,
            }}
            testID="rail-all-chats"
          >
            <Icon
              name="chat"
              size={19}
              color={() =>
                props.activeSpaceId() === null ? colors().onPrimary : colors().text
              }
            />
          </View>
          {props.totalUnread() > 0 ? (
            <View
              class="absolute -right-1.5 -top-1.5 min-w-[18px] items-center justify-center rounded-full border px-1 py-0.5"
              style={{
                backgroundColor: colors().surface,
                borderColor: colors().border,
              }}
              testID="rail-unread-badge"
            >
              <Text
                class="text-[10px] font-bold leading-[14px]"
                style={{ color: colors().text }}
              >
                {props.totalUnread() > 99 ? "99+" : String(props.totalUnread())}
              </Text>
            </View>
          ) : null}
        </View>

        {/* Matrix Spaces */}
        <Each of={props.spaces()} key={(sp) => sp.id}>
          {(sp) => {
            const room = sp();
            const active = () => props.activeSpaceId() === room.id;
            const label = room.name || room.canonicalAlias || room.id;
            return (
              <View
                role="button"
                tooltip={label}
                accessibilityLabel={label}
                onPress={() => props.onSelectSpace(room.id)}
                class="size-10 items-center justify-center rounded-xl"
                style={{
                  backgroundColor: active() ? colors().primary : colors().subtle,
                }}
                testID={`rail-space-${room.id}`}
              >
                <Text
                  class="text-[12px] font-semibold leading-[18px] tracking-tight"
                  style={{ color: active() ? colors().onPrimary : colors().text }}
                >
                  {initialsFor(label)}
                </Text>
              </View>
            );
          }}
        </Each>

        {/* Dashed + button to join or start a chat */}
        <View
          role="button"
          tooltip="New chat or join room"
          accessibilityLabel="New chat or join room"
          onPress={props.onOpenNewRoom}
          class="size-10 items-center justify-center rounded-xl border border-dashed hover:bg-black/5"
          style={{ borderColor: colors().border }}
          testID="rail-new-room"
        >
          <Icon name="plus" size={16} color={() => colors().muted} />
        </View>
      </View>

      {/* Bottom utilities */}
      <View class="items-center gap-2">
        <View
          tooltip={conn().label}
          class="size-8 items-center justify-center"
          testID="connection-indicator"
        >
          <View
            class="size-2.5 rounded-full"
            style={{ backgroundColor: conn().color }}
          />
        </View>

        <View
          role="button"
          tooltip={props.dark() ? "Switch to light theme" : "Switch to dark theme"}
          accessibilityLabel="Toggle theme"
          onPress={props.onToggleDark}
          class="size-9 items-center justify-center rounded-xl hover:bg-black/5"
          testID="rail-theme-toggle"
        >
          <Icon
            name={props.dark() ? "sun" : "moon"}
            size={16}
            color={() => colors().muted}
          />
        </View>

        <View
          role="button"
          tooltip="Sign out"
          accessibilityLabel="Sign out"
          onPress={props.onSignOut}
          class="size-9 items-center justify-center rounded-xl hover:bg-black/5"
          testID="rail-sign-out"
        >
          <Icon name="logOut" size={16} color={() => colors().muted} />
        </View>
      </View>
    </View>
  );
}
