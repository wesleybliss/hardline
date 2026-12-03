import { effect, Image, signal, Text, View } from "nsh";
import { initialsFor, type PresenceState } from "../matrix/types";
import type { ThemeColors } from "./theme";

export function presenceColor(
  presence: PresenceState | undefined,
  colors: ThemeColors,
): string {
  switch (presence) {
    case "online":
      return colors.success;
    case "unavailable":
      return colors.warning;
    default:
      return "#a1a1aa";
  }
}

export function MatrixAvatar(props: {
  name: string;
  mxcUrl?: string;
  size?: number;
  presence?: PresenceState;
  showPresence?: boolean;
  ringColor?: string;
  colors: () => ThemeColors;
  resolveMedia?: (
    mxcUrl: string,
    thumb?: { width: number; height: number; method?: "crop" | "scale" },
  ) => Promise<string | null>;
}) {
  const size = props.size ?? 38;
  const src = signal<string | null>(null);
  const loadedFor = signal<string>("");

  effect(() => {
    const uri = props.mxcUrl ?? "";
    if (!uri) {
      src.set(null);
      loadedFor.set("");
      return;
    }
    if (uri === loadedFor()) return;
    loadedFor.set(uri);
    if (uri.startsWith("data:") || uri.startsWith("http://") || uri.startsWith("https://")) {
      src.set(uri);
      return;
    }
    if (!props.resolveMedia) return;
    const px = Math.max(64, size * 2);
    void props
      .resolveMedia(uri, { width: px, height: px, method: "crop" })
      .then((resolved) => {
        if (loadedFor() === uri) src.set(resolved);
      });
  });

  const dotSize = Math.max(8, Math.round(size * 0.27));
  const fontSize = Math.max(11, Math.round(size * 0.36));

  return (
    <View class="relative" style={{ width: size, height: size }}>
      <View
        class="items-center justify-center overflow-hidden rounded-full border"
        style={{
          width: size,
          height: size,
          backgroundColor: props.colors().subtle,
          borderColor: props.colors().border,
        }}
      >
        {src() ? (
          <Image
            src={src()!}
            style={{ width: size, height: size, objectFit: "cover" }}
          />
        ) : (
          <Text
            class="font-semibold"
            style={{
              fontSize,
              lineHeight: Math.round(fontSize * 1.45),
              color: props.colors().text,
            }}
          >
            {initialsFor(props.name)}
          </Text>
        )}
      </View>
      {props.showPresence ? (
        <View
          class="absolute -bottom-0.5 -right-0.5 rounded-full border-2"
          style={{
            width: dotSize,
            height: dotSize,
            backgroundColor: presenceColor(props.presence, props.colors()),
            borderColor: props.ringColor ?? props.colors().sidebar,
          }}
        />
      ) : null}
    </View>
  );
}
