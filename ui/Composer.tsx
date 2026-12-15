import {
  Clipboard,
  computed,
  Image,
  Picker,
  signal,
  Text,
  View,
  type InputRef,
  type PickedFile,
} from "nsh";
import { Dialog, EmojiPicker, Input } from "nsh/base";
import { formatFileSize } from "../matrix/types";
import { applyFormat, type FormatKind } from "./formatText";
import { Icon } from "./Icons";
import { MAX_UPLOAD_BYTES, type PendingAttachment } from "./pendingFiles";
import type { ThemeColors } from "./theme";

const FORMAT_ITEMS: Array<{
  kind: FormatKind;
  label: string;
  tip: string;
  cls?: string;
}> = [
  { kind: "bold", label: "B", tip: "Bold (**text**)", cls: "font-bold" },
  { kind: "italic", label: "I", tip: "Italic (*text*)", cls: "italic" },
  { kind: "strike", label: "S", tip: "Strikethrough (~~text~~)", cls: "line-through" },
  { kind: "code", label: "`c`", tip: "Inline code (`code`)", cls: "font-mono text-[12px]" },
  { kind: "codeBlock", label: "```", tip: "Code block (```)", cls: "font-mono text-[12px]" },
  { kind: "quote", label: "❝", tip: "Quote (> )" },
  { kind: "bullets", label: "•", tip: "Bulleted list (- )" },
  { kind: "numbers", label: "1.", tip: "Numbered list (1. )", cls: "text-[12px]" },
  { kind: "link", label: "🔗", tip: "Link ([text](url))" },
];

export function Composer(props: {
  value: () => string;
  onChange: (text: string) => void;
  onSend: () => void;
  placeholder: () => string;
  pending: () => PendingAttachment[];
  onRemovePending: (id: string) => void;
  onPickFiles: (files: PickedFile[]) => void;
  onPasteFiles: (files: File[], uris: string[]) => void;
  replyPreview?: () => { sender: string; body: string } | null;
  onCancelReply?: () => void;
  colors: () => ThemeColors;
}) {
  const colors = props.colors;
  const formatOpen = signal(false);
  const emojiOpen = signal(false);
  const hasReply = computed(() => !!props.replyPreview?.());
  let selection = { start: 0, end: 0 };
  let inputRef: InputRef | null = null;

  const canSend = () =>
    props.value().trim().length > 0 || props.pending().length > 0;

  const applyFmt = async (kind: FormatKind) => {
    let url: string | null = null;
    if (kind === "link") {
      try {
        const clip = (await Clipboard.readText()).trim();
        if (/^https?:\/\//i.test(clip)) url = clip;
      } catch {
        /* ignore */
      }
    }
    const next = applyFormat(props.value(), selection, kind, url);
    props.onChange(next.text);
    selection = next.selection;
    inputRef?.focus();
    inputRef?.setSelection(next.selection.start, next.selection.end);
  };

  const insertAtCaret = (snippet: string) => {
    const cur = props.value();
    const len = cur.length;
    const from = Math.max(0, Math.min(selection.start, selection.end, len));
    const to = Math.max(0, Math.min(Math.max(selection.start, selection.end), len));
    props.onChange(cur.slice(0, from) + snippet + cur.slice(to));
    const at = from + snippet.length;
    selection = { start: at, end: at };
    inputRef?.focus();
    inputRef?.setSelection(at, at);
  };

  const pickFiles = async () => {
    try {
      const picked = await Picker.pickFiles({
        multiple: true,
        maxSize: MAX_UPLOAD_BYTES,
      });
      if (picked.length > 0) props.onPickFiles(picked);
    } catch {
      /* cancelled */
    }
  };

  return (
    <View class="gap-2 px-5 pb-4 pt-1" testID="composer-section">
      {/* Reply banner */}
      {hasReply() ? (
        <View
          class="flex-row items-center justify-between rounded-xl border px-3 py-1.5"
          style={{
            backgroundColor: colors().subtle,
            borderColor: colors().border,
          }}
          testID="reply-banner"
        >
          <View class="min-w-0 flex-1 flex-row items-center gap-2">
            <Icon name="reply" size={13} color={() => colors().muted} />
            <Text class="text-[12px] font-semibold leading-[18px]" style={{ color: colors().text }}>
              {props.replyPreview?.()?.sender ?? ""}
            </Text>
            <Text
              class="min-w-0 flex-1 text-[12px] leading-[18px]"
              style={{ color: colors().muted, numberOfLines: 1 }}
            >
              {props.replyPreview?.()?.body ?? ""}
            </Text>
          </View>
          <View
            role="button"
            onPress={() => props.onCancelReply?.()}
            class="rounded p-1 hover:bg-black/5"
          >
            <Icon name="x" size={13} color={() => colors().muted} />
          </View>
        </View>
      ) : null}

      {/* Pending image/file previews */}
      {props.pending().length > 0 ? (
        <View
          class="flex-row flex-wrap items-center gap-2"
          testID="pending-attachments"
        >
          <Each of={props.pending()} key={(p) => p.id}>
            {(item) => {
              const att = item();
              return (
                <View
                  class="relative flex-row items-center gap-2 rounded-xl border p-1.5 pr-2.5"
                  style={{
                    backgroundColor: colors().surface,
                    borderColor: colors().border,
                  }}
                >
                  {att.isImage && att.previewUrl ? (
                    <Image
                      src={att.previewUrl}
                      class="rounded-lg"
                      style={{ width: 44, height: 44, objectFit: "cover" }}
                    />
                  ) : (
                    <View
                      class="size-11 items-center justify-center rounded-lg"
                      style={{ backgroundColor: colors().subtle }}
                    >
                      <Icon name="paperclip" size={16} color={() => colors().muted} />
                    </View>
                  )}
                  <View class="max-w-[140px]">
                    <Text
                      class="text-[12px] font-medium leading-[18px]"
                      style={{ color: colors().text, numberOfLines: 1 }}
                    >
                      {att.name}
                    </Text>
                    <Text class="text-[11px] leading-4" style={{ color: colors().muted }}>
                      {formatFileSize(att.size)}
                    </Text>
                  </View>
                  <View
                    role="button"
                    tooltip="Remove attachment"
                    onPress={() => props.onRemovePending(att.id)}
                    class="ml-1 size-5 items-center justify-center rounded-full hover:bg-black/10"
                    style={{ backgroundColor: colors().subtle }}
                    testID={`remove-pending-${att.id}`}
                  >
                    <Icon name="x" size={11} color={() => colors().text} />
                  </View>
                </View>
              );
            }}
          </Each>
        </View>
      ) : null}

      {/* Formatting bar (toggled via Aa button) */}
      {formatOpen() ? (
        <View
          class="flex-row flex-wrap items-center gap-1 rounded-xl border px-2 py-1"
          style={{
            backgroundColor: colors().sidebar,
            borderColor: colors().border,
          }}
          testID="composer-format-bar"
        >
          {FORMAT_ITEMS.map((b) => (
            <View
              role="button"
              tooltip={b.tip}
              onPress={() => void applyFmt(b.kind)}
              class="h-7 min-w-7 items-center justify-center rounded-md px-1.5 hover:bg-black/5"
              testID={`fmt-${b.kind}`}
            >
              <Text
                class={`text-[13px] leading-5 ${b.cls ?? "font-medium"}`}
                style={{ color: colors().text }}
              >
                {b.label}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      {/* Main pill composer matching output.png */}
      <View
        class="flex-row items-center gap-1.5 rounded-[26px] border px-2.5 py-1.5"
        style={{
          backgroundColor: colors().sidebar,
          borderColor: colors().border,
        }}
        testID="composer-pill"
      >
        <View
          role="button"
          tooltip="Attach image or file"
          accessibilityLabel="Attach image or file"
          onPress={() => void pickFiles()}
          class="size-9 items-center justify-center rounded-full hover:bg-black/5"
          testID="composer-attach"
        >
          <Icon name="circlePlus" size={19} color={() => colors().text} strokeWidth={1.7} />
        </View>

        <View
          role="button"
          tooltip="Emoji"
          accessibilityLabel="Emoji"
          onPress={() => emojiOpen.set(true)}
          class="size-9 items-center justify-center rounded-full hover:bg-black/5"
          testID="composer-emoji"
        >
          <Icon name="smile" size={19} color={() => colors().text} strokeWidth={1.7} />
        </View>

        <Input
          ref={(r) => {
            inputRef = r;
          }}
          value={props.value()}
          onSelectionChange={(e) => {
            selection = { start: e.start, end: e.end };
          }}
          onChange={({ value }) => props.onChange(value)}
          onSubmit={() => {
            if (canSend()) {
              selection = { start: 0, end: 0 };
              props.onSend();
            }
          }}
          onPaste={(e) => {
            const uris = e.uris ?? [];
            const files = e.files ?? [];
            if (uris.length > 0 || files.length > 0) {
              props.onPasteFiles(files, uris);
            }
          }}
          pasteBehavior="insert"
          multiline
          submitBehavior="submit"
          returnKeyType="send"
          placeholder={props.placeholder()}
          class="min-w-0 flex-1 px-1.5 py-1.5 text-[14px] leading-[21px]"
          style={{
            color: colors().text,
            minHeight: 34,
            maxHeight: 140,
          }}
          testID="composer-input"
        />

        <View
          role="button"
          tooltip="Text formatting"
          accessibilityLabel="Text formatting"
          onPress={() => formatOpen.set(!formatOpen())}
          class="h-8 items-center justify-center rounded-full px-2 hover:bg-black/5"
          style={
            formatOpen()
              ? { backgroundColor: colors().selected }
              : undefined
          }
          testID="composer-format-toggle"
        >
          <Text
            class="text-[13px] font-semibold leading-5"
            style={{ color: formatOpen() ? colors().text : colors().muted }}
          >
            Aa
          </Text>
        </View>

        <View
          role="button"
          tooltip="Send message"
          accessibilityLabel="Send message"
          onPress={() => {
            if (canSend()) {
              selection = { start: 0, end: 0 };
              props.onSend();
            }
          }}
          class="size-9 items-center justify-center rounded-full"
          style={{
            backgroundColor: canSend() ? colors().primary : colors().subtle,
          }}
          testID="composer-send"
        >
          <Icon
            name="send"
            size={15}
            color={() => (canSend() ? colors().onPrimary : colors().muted)}
            strokeWidth={2}
          />
        </View>
      </View>

      <Dialog
        open={emojiOpen()}
        closeOnEscape
        closeOnBackdropPress
        onOpenChange={({ open }) => emojiOpen.set(open)}
        backdropClass="bg-black/40"
        class="w-[360px] rounded-2xl p-3 shadow-xl"
        style={{ backgroundColor: colors().surface }}
        accessibilityLabel="Emoji picker"
      >
        <EmojiPicker
          autoFocus
          searchable
          columns={8}
          class="h-[320px]"
          searchClass="mb-2 rounded-lg border px-2.5 py-1.5 text-[13px] leading-5"
          searchStyle={{ borderColor: colors().border, color: colors().text }}
          itemClass="size-9 items-center justify-center rounded-lg hover:bg-black/5"
          onSelect={({ emoji }) => {
            insertAtCaret(emoji);
            emojiOpen.set(false);
          }}
          onCancel={() => emojiOpen.set(false)}
        />
      </Dialog>
    </View>
  );
}
