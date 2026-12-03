import { signal, Text, View } from "nsh";
import { Dialog, Input } from "nsh/base";
import type { ThemeColors } from "./theme";

type Mode = "join" | "dm" | "create";

export function NewRoomDialog(props: {
  open: () => boolean;
  colors: () => ThemeColors;
  onJoin: (roomIdOrAlias: string) => Promise<void>;
  onStartDm: (userId: string) => Promise<void>;
  onCreateRoom: (name: string, topic: string) => Promise<void>;
  onClose: () => void;
}) {
  const colors = props.colors;
  const mode = signal<Mode>("join");
  const target = signal("");
  const topic = signal("");
  const busy = signal(false);
  const error = signal<string | null>(null);

  const resetAndClose = () => {
    target.set("");
    topic.set("");
    error.set(null);
    busy.set(false);
    props.onClose();
  };

  const submit = async () => {
    const val = target().trim();
    if (!val || busy()) return;
    busy.set(true);
    error.set(null);
    try {
      if (mode() === "join") {
        await props.onJoin(val);
      } else if (mode() === "dm") {
        await props.onStartDm(val);
      } else {
        await props.onCreateRoom(val, topic().trim());
      }
      resetAndClose();
    } catch (err) {
      error.set(err instanceof Error ? err.message : "Action failed");
      busy.set(false);
    }
  };

  return (
    <Dialog
      open={props.open()}
      closeOnEscape
      closeOnBackdropPress
      onOpenChange={({ open }) => {
        if (!open) resetAndClose();
      }}
      backdropClass="bg-black/40"
      class="w-[440px] max-w-[92%] rounded-2xl border p-5 shadow-2xl"
      style={{
        backgroundColor: colors().surface,
        borderColor: colors().border,
      }}
      testID="new-room-dialog"
      accessibilityLabel="New chat or room"
    >
      <Text class="text-[16px] font-bold leading-6" style={{ color: colors().text }}>
        New conversation
      </Text>

      <View
        class="mt-3 flex-row gap-1 rounded-full p-0.5"
        style={{ backgroundColor: colors().subtle }}
      >
        {(
          [
            { id: "join", label: "Join room" },
            { id: "dm", label: "Direct chat" },
            { id: "create", label: "Create room" },
          ] as const
        ).map((tab) => (
          <View
            role="button"
            onPress={() => {
              mode.set(tab.id);
              error.set(null);
            }}
            class="flex-1 items-center rounded-full py-1.5"
            style={{
              backgroundColor:
                mode() === tab.id ? colors().primary : "transparent",
            }}
          >
            <Text
              class="text-[12px] font-medium leading-[18px]"
              style={{
                color: mode() === tab.id ? colors().onPrimary : colors().text,
              }}
            >
              {tab.label}
            </Text>
          </View>
        ))}
      </View>

      <View class="mt-4 gap-3">
        <View class="gap-1">
          <Text class="text-[12px] font-medium leading-[18px]" style={{ color: colors().muted }}>
            {mode() === "join"
              ? "Room alias or ID"
              : mode() === "dm"
                ? "Matrix user ID"
                : "Room name"}
          </Text>
          <Input
            autoFocus
            value={target()}
            onChange={({ value }) => target.set(value)}
            onSubmit={() => void submit()}
            placeholder={
              mode() === "join"
                ? "#matrix:matrix.org"
                : mode() === "dm"
                  ? "@alice:matrix.org"
                  : "Studio Architecture"
            }
            class="rounded-xl border px-3 py-2 text-[14px] leading-[21px]"
            style={{
              backgroundColor: colors().sidebar,
              borderColor: colors().border,
              color: colors().text,
            }}
            testID="new-room-input"
          />
        </View>

        {mode() === "create" ? (
          <View class="gap-1">
            <Text class="text-[12px] font-medium leading-[18px]" style={{ color: colors().muted }}>
              Topic (optional)
            </Text>
            <Input
              value={topic()}
              onChange={({ value }) => topic.set(value)}
              onSubmit={() => void submit()}
              placeholder="What is this room about?"
              class="rounded-xl border px-3 py-2 text-[14px] leading-[21px]"
              style={{
                backgroundColor: colors().sidebar,
                borderColor: colors().border,
                color: colors().text,
              }}
            />
          </View>
        ) : null}

        {error() ? (
          <Text class="text-[12.5px] leading-[19px]" style={{ color: colors().danger }}>
            {error()!}
          </Text>
        ) : null}

        <View class="mt-1 flex-row justify-end gap-2">
          <View
            role="button"
            onPress={resetAndClose}
            class="rounded-xl border px-4 py-2"
            style={{ borderColor: colors().border }}
          >
            <Text class="text-[13px] leading-5" style={{ color: colors().muted }}>
              Cancel
            </Text>
          </View>
          <View
            role="button"
            onPress={() => void submit()}
            class="rounded-xl px-4 py-2"
            style={{ backgroundColor: colors().primary }}
            testID="new-room-submit"
          >
            <Text
              class="text-[13px] font-semibold leading-5"
              style={{ color: colors().onPrimary }}
            >
              {busy()
                ? "Working…"
                : mode() === "join"
                  ? "Join"
                  : mode() === "dm"
                    ? "Start DM"
                    : "Create"}
            </Text>
          </View>
        </View>
      </View>
    </Dialog>
  );
}
