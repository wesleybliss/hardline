import { Clipboard, openUrl, signal, Text, View } from "nsh";
import { Menu } from "nsh/desktop";
import { parseMessageBlocks, type InlineSpan } from "../matrix/markdown";
import { Icon } from "./Icons";
import type { ThemeColors } from "./theme";

function InlineSpans(props: {
  spans: InlineSpan[];
  textColor: string;
  mutedColor: string;
  linkColor: string;
  inlineCodeBg: string;
  fontSize: number;
}) {
  const lineHeight = Math.round(props.fontSize * 1.5);
  return (
    <Text
      class="min-w-0 max-w-full select-text"
      style={{
        color: props.textColor,
        fontSize: props.fontSize,
        lineHeight,
      }}
    >
      {props.spans.map((sp) => {
        const isBold = sp.styles.includes("bold");
        const isItalic = sp.styles.includes("italic");
        const isStrike = sp.styles.includes("strike");
        const isCode = sp.styles.includes("code");
        const isLink = sp.styles.includes("link") && !!sp.href;
        const isMention = sp.styles.includes("mention");

        let cls = "";
        if (isBold) cls += " font-bold";
        if (isItalic) cls += " italic";
        if (isStrike) cls += " line-through";
        if (isCode) cls += " font-mono rounded px-1";
        if (isLink || isMention) cls += " font-medium";

        const color = isLink
          ? props.linkColor
          : isMention
            ? props.linkColor
            : props.textColor;

        return (
          <Text
            class={cls.trim() || undefined}
            style={{
              color,
              fontSize: isCode ? Math.max(12, props.fontSize - 1) : props.fontSize,
              ...(isCode ? { backgroundColor: props.inlineCodeBg } : null),
            }}
            role={isLink ? "link" : undefined}
            tooltip={isLink ? sp.href : undefined}
            onPress={
              isLink
                ? () => {
                    if (sp.href && /^https?:\/\//i.test(sp.href)) {
                      void openUrl(sp.href);
                    }
                  }
                : undefined
            }
            onContextMenu={
              isLink
                ? (e) => {
                    const url = sp.href!;
                    void Menu.popup(
                      [
                        { label: "Open link", onSelect: () => void openUrl(url) },
                        {
                          label: "Copy link",
                          onSelect: () => void Clipboard.writeText(url),
                        },
                      ],
                      e.pagePosition,
                    );
                  }
                : undefined
            }
          >
            {sp.text}
          </Text>
        );
      })}
    </Text>
  );
}

function CodeBlockView(props: {
  lang: string;
  code: string;
  inverted: boolean;
  colors: () => ThemeColors;
}) {
  const copied = signal(false);
  const bg = () => (props.inverted ? "rgba(255,255,255,0.12)" : props.colors().codeBg);
  const border = () =>
    props.inverted ? "rgba(255,255,255,0.18)" : props.colors().codeBorder;
  const fg = () => (props.inverted ? props.colors().outgoingText : props.colors().text);
  const muted = () =>
    props.inverted ? "rgba(255,255,255,0.72)" : props.colors().muted;

  return (
    <View
      class="my-1 min-w-0 max-w-full overflow-hidden rounded-lg border"
      style={{ backgroundColor: bg(), borderColor: border() }}
      testID="codeblock"
    >
      <View
        class="flex-row items-center justify-between border-b px-2.5 py-1"
        style={{ borderColor: border() }}
      >
        <Text class="font-mono text-[11px] leading-4" style={{ color: muted() }}>
          {props.lang || "code"}
        </Text>
        <View
          role="button"
          tooltip="Copy code"
          onPress={() => {
            void Clipboard.writeText(props.code);
            copied.set(true);
            setTimeout(() => copied.set(false), 1500);
          }}
          class="flex-row items-center gap-1 rounded px-1.5 py-0.5 hover:bg-black/5"
        >
          <Icon name={copied() ? "check" : "copy"} size={11} color={muted} />
          <Text class="text-[11px] leading-4" style={{ color: muted() }}>
            {copied() ? "Copied" : "Copy"}
          </Text>
        </View>
      </View>
      <View selectable class="min-w-0 max-w-full px-3 py-2">
        <Text
          class="min-w-0 max-w-full select-text font-mono text-[12.5px] leading-[20px]"
          style={{ color: fg() }}
        >
          {props.code}
        </Text>
      </View>
    </View>
  );
}

export function RichText(props: {
  body: string;
  formattedBody?: string;
  hasReply?: boolean;
  inverted?: boolean;
  colors: () => ThemeColors;
  fontSize?: number;
}) {
  const fontSize = props.fontSize ?? 14;
  const inverted = !!props.inverted;
  const blocks = parseMessageBlocks(props.body, props.formattedBody, !!props.hasReply);

  const textColor = () => (inverted ? props.colors().outgoingText : props.colors().text);
  const mutedColor = () =>
    inverted ? "rgba(255,255,255,0.72)" : props.colors().muted;
  const linkColor = () => (inverted ? "#93c5fd" : props.colors().link);
  const inlineCodeBg = () =>
    inverted ? "rgba(255,255,255,0.16)" : props.colors().codeBg;

  return (
    <View selectable class="min-w-0 max-w-full gap-1">
      {blocks.map((block) => {
        switch (block.kind) {
          case "codeBlock":
            return (
              <CodeBlockView
                lang={block.lang}
                code={block.code}
                inverted={inverted}
                colors={props.colors}
              />
            );
          case "quote":
            return (
              <View
                class="min-w-0 max-w-full border-l-2 pl-2.5"
                style={{ borderColor: mutedColor() }}
              >
                <InlineSpans
                  spans={block.spans}
                  textColor={mutedColor()}
                  mutedColor={mutedColor()}
                  linkColor={linkColor()}
                  inlineCodeBg={inlineCodeBg()}
                  fontSize={fontSize}
                />
              </View>
            );
          case "listItem":
            return (
              <View class="min-w-0 max-w-full flex-row gap-1.5 pl-1">
                <Text
                  class="text-[14px]"
                  style={{ color: mutedColor(), lineHeight: Math.round(fontSize * 1.45) }}
                >
                  {block.marker}
                </Text>
                <View class="min-w-0 flex-1">
                  <InlineSpans
                    spans={block.spans}
                    textColor={textColor()}
                    mutedColor={mutedColor()}
                    linkColor={linkColor()}
                    inlineCodeBg={inlineCodeBg()}
                    fontSize={fontSize}
                  />
                </View>
              </View>
            );
          case "blank":
            return <View class="h-1.5" />;
          case "paragraph":
            return (
              <View class="min-w-0 max-w-full">
                <InlineSpans
                  spans={block.spans}
                  textColor={textColor()}
                  mutedColor={mutedColor()}
                  linkColor={linkColor()}
                  inlineCodeBg={inlineCodeBg()}
                  fontSize={fontSize}
                />
              </View>
            );
        }
      })}
    </View>
  );
}
