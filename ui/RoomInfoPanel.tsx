import { Scroll, Text, View } from "nsh";
import {
  roomDisplayName,
  userDisplayName,
  type Room,
  type UserProfile,
} from "../matrix/types";
import { Icon } from "./Icons";
import { MatrixAvatar, presenceColor } from "./MatrixAvatar";
import type { ThemeColors } from "./theme";

export function RoomInfoPanel(props: {
  room: () => Room | null;
  users: () => Record<string, UserProfile>;
  selfId: () => string;
  colors: () => ThemeColors;
  onClose: () => void;
  resolveMedia: (
    mxcUrl: string,
    thumb?: { width: number; height: number; method?: "crop" | "scale" },
  ) => Promise<string | null>;
}) {
  const colors = props.colors;
  const r = props.room();
  if (!r) return null;

  const title = roomDisplayName(r, props.users(), props.selfId());
  const members = Object.values(r.members)
    .filter((m) => m.membership === "join" || m.membership === "invite")
    .sort((a, b) => {
      const pa = props.users()[a.userId]?.presence === "online" ? 0 : 1;
      const pb = props.users()[b.userId]?.presence === "online" ? 0 : 1;
      if (pa !== pb) return pa - pb;
      return userDisplayName(a.userId, props.users(), r).localeCompare(
        userDisplayName(b.userId, props.users(), r),
      );
    });

  return (
    <View
      class="w-[270px] border-l"
      style={{
        backgroundColor: colors().sidebar,
        borderColor: colors().border,
      }}
      testID="room-info-panel"
    >
      <View
        class="h-[62px] flex-row items-center justify-between border-b px-4"
        style={{ borderColor: colors().border }}
      >
        <Text class="text-[14px] font-semibold leading-[21px]" style={{ color: colors().text }}>
          Room info
        </Text>
        <View
          role="button"
          onPress={props.onClose}
          class="size-7 items-center justify-center rounded-lg hover:bg-black/5"
        >
          <Icon name="x" size={15} color={() => colors().muted} />
        </View>
      </View>

      <Scroll class="flex-1" contentClass="p-4 gap-4">
        <View class="items-center gap-2 py-2">
          <MatrixAvatar
            name={title}
            mxcUrl={r.avatarUrl}
            size={56}
            colors={colors}
            resolveMedia={props.resolveMedia}
          />
          <Text
            class="text-center text-[15px] font-bold leading-6"
            style={{ color: colors().text }}
          >
            {title}
          </Text>
          {r.canonicalAlias ? (
            <Text
              class="font-mono text-[11.5px] leading-[17px]"
              style={{ color: colors().muted }}
            >
              {r.canonicalAlias}
            </Text>
          ) : null}
          {r.isEncrypted ? (
            <View
              class="flex-row items-center gap-1 rounded-full border px-2.5 py-0.5"
              style={{
                backgroundColor: colors().successBg,
                borderColor: colors().successBorder,
              }}
            >
              <Icon name="lock" size={11} color={() => colors().success} />
              <Text
                class="text-[11px] font-medium leading-4"
                style={{ color: colors().success }}
              >
                End-to-end encrypted room
              </Text>
            </View>
          ) : null}
        </View>

        {r.topic ? (
          <View class="gap-1">
            <Text
              class="text-[11px] font-semibold uppercase leading-4 tracking-wider"
              style={{ color: colors().muted }}
            >
              Topic
            </Text>
            <Text class="text-[13px] leading-5" style={{ color: colors().text }}>
              {r.topic}
            </Text>
          </View>
        ) : null}

        <View class="gap-2">
          <Text
            class="text-[11px] font-semibold uppercase leading-4 tracking-wider"
            style={{ color: colors().muted }}
          >
            {`Members (${r.memberCount || members.length})`}
          </Text>
          <View class="gap-1.5">
            {members.map((m) => {
              const u = props.users()[m.userId];
              const name = userDisplayName(m.userId, props.users(), r);
              const pres = u?.presence ?? "offline";
              return (
                <View class="flex-row items-center gap-2.5 rounded-lg px-1.5 py-1">
                  <MatrixAvatar
                    name={name}
                    mxcUrl={m.avatarUrl || u?.avatarUrl}
                    size={30}
                    presence={pres}
                    showPresence
                    ringColor={colors().sidebar}
                    colors={colors}
                    resolveMedia={props.resolveMedia}
                  />
                  <View class="min-w-0 flex-1">
                    <Text
                      class="text-[13px] font-medium leading-5"
                      style={{ color: colors().text, numberOfLines: 1 }}
                    >
                      {name}
                    </Text>
                    <View class="flex-row items-center gap-1">
                      <View
                        class="size-1.5 rounded-full"
                        style={{ backgroundColor: presenceColor(pres, colors()) }}
                      />
                      <Text
                        class="text-[11px] leading-4"
                        style={{ color: colors().muted, numberOfLines: 1 }}
                      >
                        {u?.statusMsg || pres}
                      </Text>
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        </View>
      </Scroll>
    </View>
  );
}
