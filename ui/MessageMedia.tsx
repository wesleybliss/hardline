import { mkdir, stat, writeFile } from "fs/promises";
import * as path from "path";
import { effect, Image, signal, Text, View } from "nsh";
import { Dialog } from "nsh/base";
import { formatFileSize, type MessageAttachment } from "../matrix/types";
import { homeDir } from "../paths";
import { Icon } from "./Icons";
import type { ThemeColors } from "./theme";

async function saveToDownloads(filename: string, bytes: Uint8Array): Promise<string> {
  const dir = path.join(homeDir(), "Downloads");
  await mkdir(dir, { recursive: true });
  const safe = filename.replace(/[/\\?%*:|"<>]/g, "_") || "download";
  const dot = safe.lastIndexOf(".");
  const stem = dot > 0 ? safe.slice(0, dot) : safe;
  const ext = dot > 0 ? safe.slice(dot) : "";
  let candidate = path.join(dir, safe);
  for (let i = 1; i < 100; i++) {
    try {
      await stat(candidate);
      candidate = path.join(dir, `${stem} (${i})${ext}`);
    } catch {
      break;
    }
  }
  await writeFile(candidate, bytes);
  return candidate;
}

export function MessageMedia(props: {
  attachment: MessageAttachment;
  inverted?: boolean;
  colors: () => ThemeColors;
  resolveMedia: (
    mxcUrl: string,
    thumb?: { width: number; height: number; method?: "crop" | "scale" },
  ) => Promise<string | null>;
  downloadRaw: (mxcUrl: string) => Promise<Uint8Array | null>;
  onSaved?: (savedPath: string) => void;
}) {
  const att = props.attachment;
  const thumbSrc = signal<string | null>(att.directUrl ?? null);
  const fullSrc = signal<string | null>(att.directUrl ?? null);
  const previewOpen = signal(false);
  const saving = signal(false);

  effect(() => {
    if (att.kind !== "image" || thumbSrc()) return;
    const mxc = att.thumbMxcUrl || att.mxcUrl;
    if (!mxc) return;
    void props
      .resolveMedia(mxc, { width: 640, height: 480, method: "scale" })
      .then((url) => {
        if (url) thumbSrc.set(url);
      });
  });

  const openPreview = () => {
    previewOpen.set(true);
    if (!fullSrc() && att.mxcUrl) {
      void props.resolveMedia(att.mxcUrl).then((url) => {
        if (url) fullSrc.set(url);
      });
    }
  };

  const handleDownload = async () => {
    if (!att.mxcUrl) return;
    saving.set(true);
    try {
      const bytes = await props.downloadRaw(att.mxcUrl);
      if (bytes) {
        const dest = await saveToDownloads(att.filename, bytes);
        props.onSaved?.(dest);
      }
    } finally {
      saving.set(false);
    }
  };

  if (att.kind === "image") {
    const w = Math.min(440, att.width || 420);
    const h =
      att.width && att.height
        ? Math.min(320, Math.max(140, Math.round((w * att.height) / att.width)))
        : 240;

    return (
      <>
        <View
          role="button"
          onPress={openPreview}
          accessibilityLabel={`View image ${att.filename}`}
          class="overflow-hidden rounded-xl"
          style={{
            backgroundColor: props.colors().subtle,
            width: w,
            maxWidth: "100%",
          }}
          testID="message-image"
        >
          {thumbSrc() ? (
            <Image
              src={thumbSrc()!}
              style={{ width: w, height: h, maxWidth: "100%", objectFit: "cover" }}
            />
          ) : (
            <View
              class="items-center justify-center gap-2"
              style={{ width: w, height: h }}
            >
              <Icon name="image" size={24} color={() => props.colors().muted} />
              <Text class="text-[12px] leading-[18px]" style={{ color: props.colors().muted }}>
                {att.filename}
              </Text>
            </View>
          )}
        </View>

        <Dialog
          open={previewOpen()}
          closeOnEscape
          closeOnBackdropPress
          onOpenChange={({ open }) => previewOpen.set(open)}
          backdropClass="bg-black/85"
          class="max-h-[92%] max-w-[92%] overflow-hidden rounded-2xl p-0 shadow-2xl"
          style={{ backgroundColor: "#111113" }}
          accessibilityLabel={att.filename}
        >
          <View style={{ width: 860, maxWidth: "100%" }}>
            <View class="h-12 flex-row items-center gap-2 border-b border-white/10 px-4">
              <Text
                class="flex-1 text-[13px] font-medium leading-5 text-white"
                style={{ numberOfLines: 1 }}
              >
                {att.filename}
              </Text>
              {att.mxcUrl ? (
                <View
                  role="button"
                  onPress={() => void handleDownload()}
                  class="flex-row items-center gap-1.5 rounded-lg px-3 py-1.5 hover:bg-white/10"
                >
                  <Icon name="download" size={14} color="#ffffff" />
                  <Text class="text-[12px] leading-[18px] text-white">
                    {saving() ? "Saving…" : "Download"}
                  </Text>
                </View>
              ) : null}
              <View
                role="button"
                onPress={() => previewOpen.set(false)}
                class="rounded-lg p-1.5 hover:bg-white/10"
              >
                <Icon name="x" size={16} color="#ffffff" />
              </View>
            </View>
            <View class="items-center justify-center p-5">
              {fullSrc() || thumbSrc() ? (
                <Image
                  src={(fullSrc() || thumbSrc())!}
                  class="rounded-lg"
                  style={{ maxHeight: 620, maxWidth: "100%", objectFit: "contain" }}
                />
              ) : null}
            </View>
          </View>
        </Dialog>
      </>
    );
  }

  // Non-image file attachment card
  const fg = () => (props.inverted ? props.colors().outgoingText : props.colors().text);
  const muted = () =>
    props.inverted ? "rgba(255,255,255,0.72)" : props.colors().muted;
  const bg = () =>
    props.inverted ? "rgba(255,255,255,0.12)" : props.colors().surface;
  const border = () =>
    props.inverted ? "rgba(255,255,255,0.2)" : props.colors().border;

  return (
    <View
      role="button"
      onPress={() => void handleDownload()}
      class="flex-row items-center gap-3 rounded-xl border px-3 py-2.5"
      style={{ backgroundColor: bg(), borderColor: border(), maxWidth: 320 }}
      testID="message-file"
    >
      <View
        class="size-9 items-center justify-center rounded-lg"
        style={{
          backgroundColor: props.inverted
            ? "rgba(255,255,255,0.16)"
            : props.colors().subtle,
        }}
      >
        <Icon name="download" size={16} color={fg} />
      </View>
      <View class="min-w-0 flex-1">
        <Text
          class="text-[13px] font-medium leading-5"
          style={{ color: fg(), numberOfLines: 1 }}
        >
          {att.filename}
        </Text>
        <Text class="text-[11px] leading-4" style={{ color: muted() }}>
          {saving()
            ? "Downloading…"
            : [formatFileSize(att.size), att.mimetype].filter(Boolean).join(" · ")}
        </Text>
      </View>
    </View>
  );
}
