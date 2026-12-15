import {
  Clipboard,
  computed,
  List,
  signal,
  Text,
  View,
  type PickedFile,
} from "nsh";
import { Input, Menu, MenuItem, MenuSeparator } from "nsh/base";
import {
  dayKey,
  formatClock,
  formatDateDivider,
  roomDisplayName,
  userDisplayName,
  type ChatMessage,
  type ReadReceipt,
  type Room,
  type UserProfile,
} from "../matrix/types";
import { Composer } from "./Composer";
import { Icon } from "./Icons";
import { MatrixAvatar, presenceColor } from "./MatrixAvatar";
import { MessageMedia } from "./MessageMedia";
import type { PendingAttachment } from "./pendingFiles";
import { RichText } from "./RichText";
import type { ThemeColors } from "./theme";

const NO_MESSAGES: ChatMessage[] = [];
const NO_RECEIPTS: ReadReceipt[] = [];

function readersLabel(
  receipts: ReadReceipt[],
  users: Record<string, UserProfile>,
  room: Room | null,
  selfId: string,
): string {
  const others = receipts
    .filter((r) => r.userId !== selfId)
    .map((r) => userDisplayName(r.userId, users, room));
  if (others.length === 0) return "";
  if (others.length === 1) return `Read by ${others[0]}`;
  if (others.length === 2) return `Read by ${others[0]} and ${others[1]}`;
  return `Read by ${others[0]}, ${others[1]} and ${others.length - 2} others`;
}

function MessageItem(props: {
  message: ChatMessage;
  showDateDivider: boolean;
  grouped: boolean;
  senderName: string;
  senderAvatar?: string;
  replySenderName: string;
  readTip: string;
  users: () => Record<string, UserProfile>;
  room: () => Room | null;
  selfId: string;
  replyTarget?: ChatMessage;
  receipts: ReadReceipt[];
  colors: () => ThemeColors;
  onReact: (eventId: string, key: string) => void;
  onReply: (msg: ChatMessage) => void;
  onEdit: (eventId: string, nextBody: string) => void;
  onDelete: (eventId: string) => void;
  onCopy: (text: string) => void;
  resolveMedia: (
    mxcUrl: string,
    thumb?: { width: number; height: number; method?: "crop" | "scale" },
  ) => Promise<string | null>;
  downloadRaw: (mxcUrl: string) => Promise<Uint8Array | null>;
  onFileSaved: (path: string) => void;
}) {
  const colors = props.colors;
  const m = props.message;
  const mine = m.sender === props.selfId;
  const hovered = signal(false);
  const editing = signal(false);
  const editDraft = signal(m.body);

  const senderName = props.senderName;
  const senderAvatar = props.senderAvatar;
  const otherReceipts = props.receipts.filter((r) => r.userId !== props.selfId);
  const readTip = props.readTip;

  const hasCaption =
    !!m.attachment &&
    !!m.body &&
    m.body.trim() !== m.attachment.filename.trim();

  const renderReactions = () =>
    m.reactions.length > 0 ? (
      <View
        class={`mt-1.5 flex-row flex-wrap gap-1.5 ${mine ? "justify-end" : ""}`}
      >
        <Each of={m.reactions} key={(r) => r.key}>
          {(item) => {
            const r = item();
            const reactionTip = () => {
              const who = r.senders
                .map((u) =>
                  u === props.selfId ? "You" : userDisplayName(u, props.users(), props.room()),
                )
                .join(", ");
              return who ? `${who} reacted with ${r.key}` : r.key;
            };
            return (
              <View
                role="button"
                tooltip={reactionTip()}
                onPress={() => props.onReact(m.id, r.key)}
                class="flex-row items-center gap-1 rounded-full border px-2 py-0.5"
                style={{
                  backgroundColor: r.mine ? colors().selected : colors().surface,
                  borderColor: r.mine ? colors().primary : colors().border,
                }}
                testID={`reaction-${m.id}-${r.key}`}
              >
                <Text class="text-[12px] leading-[18px]">{r.key}</Text>
                <Text
                  class="text-[11px] font-medium leading-4"
                  style={{ color: colors().text }}
                >
                  {String(r.senders.length)}
                </Text>
              </View>
            );
          }}
        </Each>
      </View>
    ) : null;

  const renderHoverActions = () =>
    hovered() && !m.redacted && !editing() ? (
      <View
        class="absolute right-1 top-1 z-20 flex-row items-center gap-0.5 rounded-lg border px-1 py-0.5 shadow-sm"
        style={{
          backgroundColor: colors().surface,
          borderColor: colors().border,
        }}
      >
        {["👍", "❤️"].map((emoji) => (
          <View
            role="button"
            tooltip={`React ${emoji}`}
            onPress={() => props.onReact(m.id, emoji)}
            class="size-6 items-center justify-center rounded hover:bg-black/5"
          >
            <Text class="text-[12px] leading-[18px]">{emoji}</Text>
          </View>
        ))}
        <View
          role="button"
          tooltip="Reply"
          onPress={() => props.onReply(m)}
          class="size-6 items-center justify-center rounded hover:bg-black/5"
        >
          <Icon name="reply" size={12} color={() => colors().muted} />
        </View>
        <View
          role="button"
          tooltip="Copy text"
          onPress={() => props.onCopy(m.body)}
          class="size-6 items-center justify-center rounded hover:bg-black/5"
        >
          <Icon name="copy" size={12} color={() => colors().muted} />
        </View>
        {mine ? (
          <>
            <View
              role="button"
              tooltip="Edit"
              onPress={() => {
                editDraft.set(m.body);
                editing.set(true);
              }}
              class="size-6 items-center justify-center rounded hover:bg-black/5"
            >
              <Icon name="edit" size={12} color={() => colors().muted} />
            </View>
            <View
              role="button"
              tooltip="Delete"
              onPress={() => props.onDelete(m.id)}
              class="size-6 items-center justify-center rounded hover:bg-black/5"
            >
              <Icon name="trash" size={12} color={() => colors().danger} />
            </View>
          </>
        ) : null}
      </View>
    ) : null;

  const renderReplyQuote = (inverted: boolean) =>
    props.replyTarget ? (
      <View
        class="mb-1.5 rounded-lg border-l-2 px-2.5 py-1"
        style={{
          borderColor: inverted ? "rgba(255,255,255,0.45)" : colors().muted,
          backgroundColor: inverted
            ? "rgba(255,255,255,0.1)"
            : "rgba(0,0,0,0.04)",
        }}
      >
        <Text
          class="text-[11px] font-semibold leading-4"
          style={{
            color: inverted ? "rgba(255,255,255,0.85)" : colors().text,
          }}
        >
          {props.replySenderName}
        </Text>
        <Text
          class="text-[12px] leading-[18px]"
          style={{
            color: inverted ? "rgba(255,255,255,0.72)" : colors().muted,
            numberOfLines: 2,
          }}
        >
          {props.replyTarget.redacted
            ? "Message deleted"
            : props.replyTarget.body}
        </Text>
      </View>
    ) : null;

  return (
    <View
      class="relative w-full min-w-0 py-1"
      onMouseEnter={() => hovered.set(true)}
      onMouseLeave={() => hovered.set(false)}
      testID={`msg-${m.id}`}
    >
      {renderHoverActions()}
      {/* Date divider line (matches output.png "Today") */}
      {props.showDateDivider ? (
        <View class="my-4 flex-row items-center gap-3 px-2">
          <View class="h-px flex-1" style={{ backgroundColor: colors().border }} />
          <Text
            class="text-[11.5px] font-medium leading-[17px]"
            style={{ color: colors().muted }}
          >
            {formatDateDivider(m.ts)}
          </Text>
          <View class="h-px flex-1" style={{ backgroundColor: colors().border }} />
        </View>
      ) : null}

      {mine ? (
        /* Outgoing message — right-aligned black bubble matching output.png */
        <View
          class="w-full min-w-0 items-end pl-14"
          style={{ marginTop: props.grouped ? 2 : 10 }}
        >
          <View class="min-w-0 max-w-full items-end">
            {editing() ? (
              <View
                class="w-[360px] max-w-full gap-2 rounded-2xl border p-3"
                style={{
                  backgroundColor: colors().surface,
                  borderColor: colors().border,
                }}
              >
                <Input
                  autoFocus
                  multiline
                  value={editDraft()}
                  onChange={({ value }) => editDraft.set(value)}
                  class="rounded-lg border px-2.5 py-1.5 text-[14px] leading-[21px]"
                  style={{ borderColor: colors().border, color: colors().text }}
                />
                <View class="flex-row justify-end gap-2">
                  <View
                    role="button"
                    onPress={() => editing.set(false)}
                    class="rounded-lg px-2.5 py-1"
                  >
                    <Text class="text-[12px] leading-[18px]" style={{ color: colors().muted }}>
                      Cancel
                    </Text>
                  </View>
                  <View
                    role="button"
                    onPress={() => {
                      props.onEdit(m.id, editDraft());
                      editing.set(false);
                    }}
                    class="rounded-lg px-3 py-1"
                    style={{ backgroundColor: colors().primary }}
                  >
                    <Text
                      class="text-[12px] font-medium leading-[18px]"
                      style={{ color: colors().onPrimary }}
                    >
                      Save
                    </Text>
                  </View>
                </View>
              </View>
            ) : m.redacted ? (
              <View
                class="min-w-0 max-w-full rounded-2xl border px-3.5 py-2"
                style={{
                  borderColor: colors().border,
                  backgroundColor: colors().subtle,
                }}
              >
                <Text
                  class="italic text-[13px] leading-5"
                  style={{ color: colors().muted }}
                >
                  Message deleted
                </Text>
              </View>
            ) : (
              <View
                class={`min-w-0 max-w-full overflow-hidden rounded-[20px] ${
                  m.attachment?.kind === "image" ? "p-1.5" : "px-4 py-2.5"
                }`}
                style={{ backgroundColor: colors().outgoingBg }}
                testID={`bubble-${m.id}`}
              >
                {renderReplyQuote(true)}
                {m.attachment ? (
                  <MessageMedia
                    attachment={m.attachment}
                    inverted
                    colors={colors}
                    resolveMedia={props.resolveMedia}
                    downloadRaw={props.downloadRaw}
                    onSaved={props.onFileSaved}
                  />
                ) : null}
                {!m.attachment || hasCaption ? (
                  <View
                    class={
                      m.attachment
                        ? "min-w-0 max-w-full px-2.5 pb-1.5 pt-2"
                        : "min-w-0 max-w-full"
                    }
                  >
                    <RichText
                      body={m.body}
                      formattedBody={m.formattedBody}
                      hasReply={!!m.replyToId}
                      inverted
                      colors={colors}
                    />
                  </View>
                ) : null}
              </View>
            )}

            {/* Timestamp + Read / Delivery status */}
            <View class="mt-1 flex-row items-center gap-1.5 pr-1">
              {m.edited ? (
                <Text class="text-[11px] leading-4" style={{ color: colors().muted }}>
                  (edited)
                </Text>
              ) : null}
              <Text class="text-[11px] leading-4" style={{ color: colors().muted }}>
                {formatClock(m.ts)}
              </Text>
              {m.status === "sending" ? (
                <View tooltip="Sending…" class="flex-row items-center">
                  <Icon name="clock" size={12} color={() => colors().muted} />
                </View>
              ) : m.status === "failed" ? (
                <View tooltip="Failed to send" class="flex-row items-center">
                  <Icon name="alertCircle" size={12} color={() => colors().danger} />
                </View>
              ) : otherReceipts.length > 0 ? (
                <View
                  tooltip={readTip}
                  class="flex-row items-center"
                  testID={`read-receipt-${m.id}`}
                >
                  <Icon name="checkCheck" size={13} color={() => colors().success} />
                </View>
              ) : (
                <View tooltip="Sent" class="flex-row items-center">
                  <Icon name="check" size={12} color={() => colors().muted} />
                </View>
              )}
            </View>
            {renderReactions()}
          </View>
        </View>
      ) : (
        /* Incoming message — left-aligned avatar + header + soft card matching output.png */
        <View
          class="w-full min-w-0 flex-row items-start gap-2.5"
          style={{ marginTop: props.grouped ? 2 : 12 }}
        >
          {props.grouped ? (
            <View class="w-[34px] shrink-0" />
          ) : (
            <View class="mt-0.5 shrink-0">
              <MatrixAvatar
                name={senderName}
                mxcUrl={senderAvatar}
                size={34}
                colors={colors}
                resolveMedia={props.resolveMedia}
              />
            </View>
          )}
          <View class="min-w-0 flex-1 items-start pr-12">
            {!props.grouped ? (
              <View class="mb-1 flex-row items-baseline gap-2">
                <Text
                  class="text-[13px] font-semibold leading-5"
                  style={{ color: colors().text }}
                >
                  {senderName}
                </Text>
                <Text class="text-[11px] leading-4" style={{ color: colors().muted }}>
                  {formatClock(m.ts)}
                </Text>
                {m.edited ? (
                  <Text class="text-[11px] leading-4" style={{ color: colors().muted }}>
                    (edited)
                  </Text>
                ) : null}
              </View>
            ) : null}

            {m.redacted ? (
              <View
                class="min-w-0 max-w-full rounded-2xl border px-3.5 py-2"
                style={{
                  borderColor: colors().border,
                  backgroundColor: colors().subtle,
                }}
              >
                <Text
                  class="italic text-[13px] leading-5"
                  style={{ color: colors().muted }}
                >
                  Message deleted
                </Text>
              </View>
            ) : m.encryptedPlaceholder ? (
              <View
                class="min-w-0 max-w-full flex-row items-center gap-2 rounded-2xl border px-3.5 py-2.5"
                style={{
                  backgroundColor: colors().incomingBg,
                  borderColor: colors().incomingBorder,
                }}
              >
                <Icon name="lock" size={14} color={() => colors().muted} />
                <Text
                  class="min-w-0 flex-1 italic text-[13px] leading-5"
                  style={{ color: colors().muted }}
                >
                  {m.body}
                </Text>
              </View>
            ) : (
              <View
                class={`min-w-0 max-w-full overflow-hidden rounded-2xl border ${
                  m.attachment?.kind === "image" ? "" : "px-3.5 py-2.5"
                }`}
                style={{
                  backgroundColor: colors().incomingBg,
                  borderColor: colors().incomingBorder,
                }}
                testID={`bubble-${m.id}`}
              >
                {renderReplyQuote(false)}
                {m.attachment ? (
                  <MessageMedia
                    attachment={m.attachment}
                    colors={colors}
                    resolveMedia={props.resolveMedia}
                    downloadRaw={props.downloadRaw}
                    onSaved={props.onFileSaved}
                  />
                ) : null}
                {!m.attachment || hasCaption ? (
                  <View
                    class={
                      m.attachment?.kind === "image"
                        ? "min-w-0 max-w-full px-3.5 py-2.5"
                        : m.attachment
                          ? "min-w-0 max-w-full pt-2"
                          : "min-w-0 max-w-full"
                    }
                  >
                    <RichText
                      body={m.body}
                      formattedBody={m.formattedBody}
                      hasReply={!!m.replyToId}
                      colors={colors}
                    />
                  </View>
                ) : null}
              </View>
            )}
            {renderReactions()}
          </View>
        </View>
      )}
    </View>
  );
}

export function ChatView(props: {
  room: () => Room | null;
  users: () => Record<string, UserProfile>;
  selfId: () => string;
  draft: () => string;
  pending: () => PendingAttachment[];
  replyTo: () => ChatMessage | null;
  infoOpen: () => boolean;
  colors: () => ThemeColors;
  onDraftChange: (text: string) => void;
  onSend: () => void;
  onRemovePending: (id: string) => void;
  onPickFiles: (files: PickedFile[]) => void;
  onFileDrop: (uris: string[]) => void;
  onPasteFiles: (files: File[], uris: string[]) => void;
  onReply: (msg: ChatMessage | null) => void;
  onReact: (eventId: string, key: string) => void;
  onEdit: (eventId: string, nextBody: string) => void;
  onDelete: (eventId: string) => void;
  onLoadOlder: () => void;
  onOpenSearchCurrent: () => void;
  onOpenSearchAll: () => void;
  onToggleInfo: () => void;
  onMarkRead: () => void;
  onLeaveRoom: () => void;
  onCopyToast: (msg: string) => void;
  resolveMedia: (
    mxcUrl: string,
    thumb?: { width: number; height: number; method?: "crop" | "scale" },
  ) => Promise<string | null>;
  downloadRaw: (mxcUrl: string) => Promise<Uint8Array | null>;
}) {
  const colors = props.colors;
  const hasRoom = computed(() => props.room() !== null);
  const selfId = computed(() => props.selfId());
  const messages = computed(() => props.room()?.messages ?? NO_MESSAGES);
  const inverted = computed(() => [...messages()].reverse());
  const roomId = computed(() => props.room()?.id ?? "");

  const title = computed(() => {
    const r = props.room();
    if (!r) return "";
    return roomDisplayName(r, props.users(), props.selfId());
  });

  const subtitle = computed(() => {
    const r = props.room();
    if (!r) return "";
    if (r.isDirect && r.dmUserId) {
      const u = props.users()[r.dmUserId];
      const presenceLabel =
        u?.presence === "online"
          ? "Online"
          : u?.presence === "unavailable"
            ? "Away"
            : "Offline";
      return [r.dmUserId, presenceLabel, u?.statusMsg].filter(Boolean).join(" · ");
    }
    const parts: string[] = [];
    if (r.canonicalAlias) parts.push(r.canonicalAlias);
    else parts.push(r.id);
    if (r.memberCount > 0) {
      parts.push(`${r.memberCount} ${r.memberCount === 1 ? "member" : "members"}`);
    }
    return parts.join(" · ");
  });

  const roomAvatar = computed(() => {
    const r = props.room();
    if (!r) return undefined;
    if (r.avatarUrl) return r.avatarUrl;
    if (r.isDirect && r.dmUserId) {
      return r.members[r.dmUserId]?.avatarUrl || props.users()[r.dmUserId]?.avatarUrl;
    }
    return undefined;
  });

  const dmPresence = computed(() => {
    const r = props.room();
    if (!r || !r.isDirect || !r.dmUserId) return undefined;
    return props.users()[r.dmUserId]?.presence ?? "offline";
  });

  const isEncrypted = computed(() => !!props.room()?.isEncrypted);
  const showDmPresence = computed(() => !!props.room()?.isDirect && !!dmPresence());

  const typingText = computed(() => {
    const r = props.room();
    if (!r || r.typingUserIds.length === 0) return "";
    const users = props.users();
    const names = r.typingUserIds.map((id) => userDisplayName(id, users, r));
    if (names.length === 1) return `${names[0]} is typing…`;
    if (names.length === 2) return `${names[0]} and ${names[1]} are typing…`;
    return `${names[0]}, ${names[1]} and ${names.length - 2} others are typing…`;
  });

  const hasTyping = computed(() => typingText().length > 0);

  return (
    <View
      class="min-w-0 flex-1"
      style={{ backgroundColor: colors().background }}
      onFileDrop={(e) => {
        if (e.uris && e.uris.length > 0) props.onFileDrop(e.uris);
      }}
      testID="chat-view"
    >
      {!hasRoom() ? (
        <View class="flex-1 items-center justify-center gap-2 p-8">
          <Icon name="chat" size={32} color={() => colors().muted} />
          <Text class="text-[15px] font-medium leading-6" style={{ color: colors().text }}>
            Select a conversation
          </Text>
          <Text class="text-[13px] leading-5" style={{ color: colors().muted }}>
            Pick a DM or room from the sidebar, or press + to join one.
          </Text>
        </View>
      ) : (
        <>
          {/* Conversation header matching output.png */}
          <View
            class="h-[62px] flex-row items-center justify-between border-b px-5"
            style={{
              backgroundColor: colors().background,
              borderColor: colors().border,
            }}
            testID="chat-header"
          >
            <View class="min-w-0 flex-1 flex-row items-center gap-3">
              <MatrixAvatar
                name={title()}
                mxcUrl={roomAvatar()}
                size={38}
                presence={dmPresence()}
                showPresence={!!props.room()?.isDirect}
                ringColor={colors().background}
                colors={colors}
                resolveMedia={props.resolveMedia}
              />
              <View class="min-w-0 flex-1 gap-0.5">
                <View class="flex-row items-center gap-2">
                  <Text
                    class="text-[15px] font-bold leading-6"
                    style={{ color: colors().text, numberOfLines: 1 }}
                    testID="chat-title"
                  >
                    {title()}
                  </Text>
                  {isEncrypted() ? (
                    <View
                      class="flex-row items-center gap-1 rounded-full border px-2 py-0.5"
                      style={{
                        backgroundColor: colors().successBg,
                        borderColor: colors().successBorder,
                      }}
                      testID="encrypted-badge"
                    >
                      <Icon name="lock" size={10} color={() => colors().success} />
                      <Text
                        class="text-[11px] font-medium leading-4"
                        style={{ color: colors().success }}
                      >
                        Encrypted
                      </Text>
                    </View>
                  ) : null}
                </View>
                <View class="flex-row items-center gap-1.5">
                  {showDmPresence() ? (
                    <View
                      class="size-1.5 rounded-full"
                      style={{
                        backgroundColor: presenceColor(dmPresence(), colors()),
                      }}
                    />
                  ) : null}
                  <Text
                    class="font-mono text-[11.5px] leading-[17px]"
                    style={{ color: colors().muted, numberOfLines: 1 }}
                  >
                    {subtitle()}
                  </Text>
                </View>
              </View>
            </View>

            {/* Right header actions: Search, Info Panel, Overflow Menu */}
            <View class="flex-row items-center gap-1">
              <View
                role="button"
                tooltip="Search in this chat"
                accessibilityLabel="Search in this chat"
                onPress={props.onOpenSearchCurrent}
                class="size-9 items-center justify-center rounded-lg hover:bg-black/5"
                testID="header-search-btn"
              >
                <Icon name="search" size={17} color={() => colors().text} />
              </View>

              <View
                role="button"
                tooltip="Room info and members"
                accessibilityLabel="Toggle room info"
                onPress={props.onToggleInfo}
                class="size-9 items-center justify-center rounded-lg hover:bg-black/5"
                style={
                  props.infoOpen()
                    ? { backgroundColor: colors().selected }
                    : undefined
                }
                testID="header-info-btn"
              >
                <Icon name="panelRight" size={17} color={() => colors().text} />
              </View>

              <Menu
                placement="bottom"
                align="end"
                offset={6}
                popupClass="min-w-[190px] rounded-xl border py-1 shadow-lg"
                popupStyle={{
                  backgroundColor: colors().surface,
                  borderColor: colors().border,
                }}
                trigger={
                  <View
                    role="button"
                    tooltip="More actions"
                    accessibilityLabel="Room menu"
                    class="size-9 items-center justify-center rounded-lg hover:bg-black/5"
                    testID="header-more-btn"
                  >
                    <Icon name="moreVertical" size={17} color={() => colors().text} />
                  </View>
                }
              >
                <MenuItem
                  class="px-3 py-1.5 hover:bg-black/5"
                  onSelect={props.onOpenSearchCurrent}
                >
                  <Text class="text-[13px] leading-5" style={{ color: colors().text }}>
                    Search current chat
                  </Text>
                </MenuItem>
                <MenuItem
                  class="px-3 py-1.5 hover:bg-black/5"
                  onSelect={props.onOpenSearchAll}
                >
                  <Text class="text-[13px] leading-5" style={{ color: colors().text }}>
                    Search all chats
                  </Text>
                </MenuItem>
                <MenuItem
                  class="px-3 py-1.5 hover:bg-black/5"
                  onSelect={props.onMarkRead}
                >
                  <Text class="text-[13px] leading-5" style={{ color: colors().text }}>
                    Mark as read
                  </Text>
                </MenuItem>
                <MenuItem
                  class="px-3 py-1.5 hover:bg-black/5"
                  onSelect={() => {
                    const r = props.room();
                    if (!r) return;
                    void Clipboard.writeText(r.canonicalAlias || r.id);
                    props.onCopyToast("Room address copied");
                  }}
                >
                  <Text class="text-[13px] leading-5" style={{ color: colors().text }}>
                    Copy room address
                  </Text>
                </MenuItem>
                <MenuSeparator
                  class="my-1 h-px"
                  style={{ backgroundColor: colors().border }}
                />
                <MenuItem
                  class="px-3 py-1.5 hover:bg-black/5"
                  onSelect={props.onLeaveRoom}
                >
                  <Text class="text-[13px] leading-5" style={{ color: colors().danger }}>
                    Leave room
                  </Text>
                </MenuItem>
              </Menu>
            </View>
          </View>

          {/* Message timeline */}
          <Each of={[roomId()]}>
            {() => (
              <View selectable class="min-w-0 flex-1">
                <List
                  each={inverted()}
                  inverted
                  estimatedItemSize={88}
                  style={{ flex: 1, minWidth: 0 }}
                  contentClass="px-6 py-4"
                  keyExtractor={(m) => m.id}
                  testID="message-list"
                  onLoadMore={() => {
                    if (props.room()?.hasMore) props.onLoadOlder();
                  }}
                  empty={
                    <View class="items-center justify-center py-16">
                      <Text class="text-[13px] leading-5" style={{ color: colors().muted }}>
                        No messages yet — say hello!
                      </Text>
                    </View>
                  }
                >
                  {(item, i) => {
                    const older = computed(() => inverted()[i() + 1]);
                    const showDateDivider = computed(() => {
                      const m = item();
                      if (!m) return false;
                      const o = older();
                      return !o || dayKey(o.ts) !== dayKey(m.ts);
                    });
                    const grouped = computed(() => {
                      const m = item();
                      const o = older();
                      return (
                        !showDateDivider() &&
                        !!m &&
                        !!o &&
                        o.sender === m.sender &&
                        m.ts - o.ts < 5 * 60 * 1000
                      );
                    });
                    const receipts = computed(() => {
                      const m = item();
                      if (!m) return NO_RECEIPTS;
                      return props.room()?.receipts[m.id] ?? NO_RECEIPTS;
                    });
                    const replyTarget = computed(() => {
                      const id = item()?.replyToId;
                      if (!id) return undefined;
                      return props.room()?.messages.find((x) => x.id === id);
                    });
                    const senderName = computed(() => {
                      const m = item();
                      if (!m) return "";
                      return userDisplayName(m.sender, props.users(), props.room());
                    });
                    const senderAvatar = computed(() => {
                      const m = item();
                      if (!m) return undefined;
                      const r = props.room();
                      return r?.members[m.sender]?.avatarUrl || props.users()[m.sender]?.avatarUrl;
                    });
                    const replySenderName = computed(() => {
                      const rt = replyTarget();
                      if (!rt) return "";
                      return userDisplayName(rt.sender, props.users(), props.room());
                    });
                    const readTip = computed(() => {
                      const list = receipts();
                      if (list.length === 0) return "";
                      return readersLabel(list, props.users(), props.room(), selfId());
                    });

                    return () => {
                      const m = item();
                      if (!m) return null;
                      return (
                        <MessageItem
                          message={m}
                          showDateDivider={showDateDivider()}
                          grouped={grouped()}
                          senderName={senderName()}
                          senderAvatar={senderAvatar()}
                          replySenderName={replySenderName()}
                          readTip={readTip()}
                          users={props.users}
                          room={props.room}
                          selfId={selfId()}
                          replyTarget={replyTarget()}
                          receipts={receipts()}
                          colors={colors}
                          onReact={props.onReact}
                          onReply={(msg) => props.onReply(msg)}
                          onEdit={props.onEdit}
                          onDelete={props.onDelete}
                          onCopy={(txt) => {
                            void Clipboard.writeText(txt);
                            props.onCopyToast("Message copied");
                          }}
                          resolveMedia={props.resolveMedia}
                          downloadRaw={props.downloadRaw}
                          onFileSaved={(p) => props.onCopyToast(`Saved to ${p}`)}
                        />
                      );
                    };
                  }}
                </List>
              </View>
            )}
          </Each>

          {/* Typing indicator */}
          <View class="h-5 justify-center px-6" testID="typing-indicator">
            {hasTyping() ? (
              <Text
                class="italic text-[12px] leading-[18px]"
                style={{ color: colors().muted }}
              >
                {typingText()}
              </Text>
            ) : null}
          </View>

          {/* Composer */}
          <Composer
            value={props.draft}
            onChange={props.onDraftChange}
            onSend={props.onSend}
            placeholder={() => "Write a message…"}
            pending={props.pending}
            onRemovePending={props.onRemovePending}
            onPickFiles={props.onPickFiles}
            onPasteFiles={props.onPasteFiles}
            replyPreview={() => {
              const rt = props.replyTo();
              if (!rt) return null;
              return {
                sender: userDisplayName(rt.sender, props.users(), props.room()),
                body: rt.body || rt.attachment?.filename || "",
              };
            }}
            onCancelReply={() => props.onReply(null)}
            colors={colors}
          />
        </>
      )}
    </View>
  );
}
