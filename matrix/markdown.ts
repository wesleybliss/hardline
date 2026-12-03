/**
 * Markdown & Matrix HTML (`org.matrix.custom.html`) parsing and conversion.
 *
 * Supports:
 * - Fenced triple-backtick codeblocks (```lang ... ```) -> monospace block
 * - Inline formatting: **bold**, *italic* / _italic_, ~~strike~~, `code`,
 *   [label](url), bare https:// URLs, @user:server / #room:server mentions
 * - Blockquotes (> ...), bulleted lists (- / * / •), numbered lists (1. ...)
 * - Outgoing Markdown -> Matrix HTML so Element/FluffyChat render rich messages
 * - Incoming Matrix HTML -> normalized Markdown for unified rendering
 */

export type InlineStyle = "bold" | "italic" | "strike" | "code" | "link" | "mention";

export type InlineSpan = {
  text: string;
  styles: InlineStyle[];
  href?: string;
};

export type MessageBlock =
  | { kind: "codeBlock"; lang: string; code: string }
  | { kind: "quote"; spans: InlineSpan[] }
  | { kind: "listItem"; marker: string; spans: InlineSpan[] }
  | { kind: "paragraph"; spans: InlineSpan[] }
  | { kind: "blank" };

function escapeHtml(s: string): string {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function unescapeHtml(s: string): string {
  return s
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex: string) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : _m;
    })
    .replace(/&#([0-9]+);/g, (_m, dec: string) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : _m;
    })
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&nbsp;", " ")
    .replaceAll("&amp;", "&");
}

/**
 * Strip Matrix `<mx-reply>...</mx-reply>` fallback prefix from formatted_body
 * and convert standard Matrix HTML tags to Markdown for our unified renderer.
 */
export function matrixHtmlToMarkdown(html: string): string {
  let s = html.replace(/<mx-reply>[\s\S]*?<\/mx-reply>/gi, "");

  // Fenced codeblocks: <pre><code class="language-ts">...</code></pre> or <pre>...</pre>
  s = s.replace(
    /<pre>\s*<code(?:\s+class="[^"]*language-([a-zA-Z0-9_+-]+)[^"]*")?[^>]*>([\s\S]*?)<\/code>\s*<\/pre>/gi,
    (_m, lang: string | undefined, code: string) => {
      const clean = unescapeHtml(code).replace(/\n$/, "");
      return `\n\`\`\`${lang ?? ""}\n${clean}\n\`\`\`\n`;
    },
  );
  s = s.replace(/<pre[^>]*>([\s\S]*?)<\/pre>/gi, (_m, code: string) => {
    const clean = unescapeHtml(code.replace(/<[^>]+>/g, "")).replace(/\n$/, "");
    return `\n\`\`\`\n${clean}\n\`\`\`\n`;
  });

  // Inline code
  s = s.replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, (_m, code: string) => {
    return `\`${unescapeHtml(code)}\``;
  });

  // Links
  s = s.replace(
    /<a\s+[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi,
    (_m, href: string, label: string) => {
      const text = unescapeHtml(label.replace(/<[^>]+>/g, ""));
      const url = unescapeHtml(href);
      if (text === url || text.startsWith("@") || text.startsWith("#")) {
        return text;
      }
      return `[${text}](${url})`;
    },
  );

  // Basic inline emphasis
  s = s.replace(/<(strong|b)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/gi, "**$2**");
  s = s.replace(/<(em|i)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/gi, "*$2*");
  s = s.replace(/<(del|s|strike)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/gi, "~~$2~~");

  // Blockquotes
  s = s.replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, (_m, inner: string) => {
    const stripped = inner
      .replace(/<\/p>\s*<p[^>]*>/gi, "\n")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/?p[^>]*>/gi, "")
      .trim();
    return (
      "\n" +
      stripped
        .split("\n")
        .map((line) => `> ${line}`)
        .join("\n") +
      "\n"
    );
  });

  // Lists
  s = s.replace(/<ol[^>]*>([\s\S]*?)<\/ol>/gi, (_m, inner: string) => {
    let idx = 1;
    return (
      "\n" +
      inner.replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_lm, item: string) => {
        return `${idx++}. ${item.trim()}\n`;
      })
    );
  });
  s = s.replace(/<ul[^>]*>([\s\S]*?)<\/ul>/gi, (_m, inner: string) => {
    return (
      "\n" +
      inner.replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_lm, item: string) => {
        return `- ${item.trim()}\n`;
      })
    );
  });

  // Headings -> bold line
  s = s.replace(/<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/gi, "\n**$1**\n");

  // Paragraphs & line breaks
  s = s.replace(/<br\s*\/?>/gi, "\n");
  s = s.replace(/<\/p>\s*<p[^>]*>/gi, "\n\n");
  s = s.replace(/<\/?(?:p|div|span|font)[^>]*>/gi, "");

  // Strip any remaining unknown tags
  s = s.replace(/<[^>]+>/g, "");
  return unescapeHtml(s).replace(/^\n+|\n+$/g, "");
}

/** Strip legacy Matrix reply fallback lines (`> <@user:srv> ...`) from plain text body. */
export function stripReplyFallback(body: string, hasReply: boolean): string {
  if (!hasReply || !body.startsWith("> ")) return body;
  const lines = body.split("\n");
  let i = 0;
  while (i < lines.length && lines[i]!.startsWith(">")) i++;
  if (i < lines.length && lines[i] === "") i++;
  const rest = lines.slice(i).join("\n");
  return rest.length > 0 ? rest : body;
}

/** Parse inline Markdown spans from a single line. */
export function parseInline(raw: string): InlineSpan[] {
  const spans: InlineSpan[] = [];
  const push = (text: string, styles: InlineStyle[] = [], href?: string) => {
    if (!text) return;
    const prev = spans[spans.length - 1];
    if (
      prev &&
      prev.href === href &&
      prev.styles.length === styles.length &&
      prev.styles.every((st, idx) => st === styles[idx])
    ) {
      prev.text += text;
    } else {
      spans.push({ text, styles, href });
    }
  };

  let i = 0;
  while (i < raw.length) {
    // Inline code `...`
    if (raw[i] === "`") {
      const end = raw.indexOf("`", i + 1);
      if (end > i + 1) {
        push(raw.slice(i + 1, end), ["code"]);
        i = end + 1;
        continue;
      }
    }

    // Markdown link [label](https://...)
    if (raw[i] === "[") {
      const mid = raw.indexOf("](", i + 1);
      if (mid > i + 1) {
        const close = raw.indexOf(")", mid + 2);
        if (close > mid + 2) {
          const label = raw.slice(i + 1, mid);
          const url = raw.slice(mid + 2, close).trim();
          if (/^https?:\/\//i.test(url)) {
            push(label, ["link"], url);
            i = close + 1;
            continue;
          }
        }
      }
    }

    // Bold **...**
    if (raw.startsWith("**", i)) {
      const end = raw.indexOf("**", i + 2);
      if (end > i + 2) {
        const inner = parseInline(raw.slice(i + 2, end));
        for (const sp of inner) {
          push(sp.text, [...new Set([...sp.styles, "bold" as const])], sp.href);
        }
        i = end + 2;
        continue;
      }
    }

    // Strikethrough ~~...~~
    if (raw.startsWith("~~", i)) {
      const end = raw.indexOf("~~", i + 2);
      if (end > i + 2) {
        const inner = parseInline(raw.slice(i + 2, end));
        for (const sp of inner) {
          push(sp.text, [...new Set([...sp.styles, "strike" as const])], sp.href);
        }
        i = end + 2;
        continue;
      }
    }

    // Italic *...* or _..._ (avoid snake_case inside words)
    if (
      (raw[i] === "*" || raw[i] === "_") &&
      (i === 0 || !/[a-zA-Z0-9]/.test(raw[i - 1]!))
    ) {
      const mark = raw[i]!;
      if (raw[i + 1] !== mark && raw[i + 1] !== " ") {
        const end = raw.indexOf(mark, i + 1);
        if (end > i + 1 && raw[end - 1] !== " ") {
          const inner = parseInline(raw.slice(i + 1, end));
          for (const sp of inner) {
            push(sp.text, [...new Set([...sp.styles, "italic" as const])], sp.href);
          }
          i = end + 1;
          continue;
        }
      }
    }

    // Bare URL https://... or http://...
    if (raw.startsWith("https://", i) || raw.startsWith("http://", i)) {
      const m = /^https?:\/\/[^\s<>()]+/i.exec(raw.slice(i));
      if (m) {
        let url = m[0]!;
        while (/[.,;:!?]$/.test(url)) url = url.slice(0, -1);
        push(url, ["link"], url);
        i += url.length;
        continue;
      }
    }

    // Matrix mention @user:server or #room:server
    if (
      (raw[i] === "@" || raw[i] === "#") &&
      (i === 0 || /[\s(]/.test(raw[i - 1]!))
    ) {
      const m = /^[@#][a-zA-Z0-9._=/-]+:[a-zA-Z0-9.-]+/.exec(raw.slice(i));
      if (m) {
        push(m[0]!, ["mention"]);
        i += m[0]!.length;
        continue;
      }
    }

    push(raw[i]!);
    i++;
  }

  return spans;
}

/**
 * Parse a message (with optional Matrix HTML formatted_body) into renderable blocks.
 * Handles fenced ``` codeblocks cleanly (including optional language tag on opening fence).
 */
export function parseMessageBlocks(
  body: string,
  formattedBody?: string,
  hasReply = false,
): MessageBlock[] {
  const source = formattedBody
    ? matrixHtmlToMarkdown(formattedBody)
    : stripReplyFallback(body, hasReply);

  const blocks: MessageBlock[] = [];
  const lines = source.split("\n");
  let i = 0;

  while (i < lines.length) {
    const line = lines[i]!;

    // Triple-backtick fenced codeblock (opening on its own line or inline ```code```)
    const trimmed = line.trimStart();
    if (trimmed.startsWith("```")) {
      const afterTicks = trimmed.slice(3);
      // Single-line fenced block: ```some code```
      const sameLineClose = afterTicks.indexOf("```");
      if (sameLineClose >= 0) {
        blocks.push({
          kind: "codeBlock",
          lang: "",
          code: afterTicks.slice(0, sameLineClose).trim(),
        });
        i++;
        continue;
      }
      const lang = afterTicks.trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length) {
        if (lines[i]!.trimStart().startsWith("```")) {
          i++;
          break;
        }
        codeLines.push(lines[i]!);
        i++;
      }
      blocks.push({
        kind: "codeBlock",
        lang,
        code: codeLines.join("\n"),
      });
      continue;
    }

    // Inline triple-backticks inside a line: e.g. "try ```const x = 1``` here"
    const inlineFenceStart = line.indexOf("```");
    if (inlineFenceStart > 0) {
      const before = line.slice(0, inlineFenceStart).trimEnd();
      if (before) blocks.push({ kind: "paragraph", spans: parseInline(before) });
      const rest = line.slice(inlineFenceStart + 3);
      const inlineClose = rest.indexOf("```");
      if (inlineClose >= 0) {
        blocks.push({
          kind: "codeBlock",
          lang: "",
          code: rest.slice(0, inlineClose),
        });
        const after = rest.slice(inlineClose + 3).trimStart();
        if (after) blocks.push({ kind: "paragraph", spans: parseInline(after) });
        i++;
        continue;
      } else {
        const lang = rest.trim();
        const codeLines: string[] = [];
        i++;
        while (i < lines.length) {
          if (lines[i]!.trimStart().startsWith("```")) {
            i++;
            break;
          }
          codeLines.push(lines[i]!);
          i++;
        }
        blocks.push({ kind: "codeBlock", lang, code: codeLines.join("\n") });
        continue;
      }
    }

    if (line.trim().length === 0) {
      if (blocks.length > 0 && blocks[blocks.length - 1]!.kind !== "blank") {
        blocks.push({ kind: "blank" });
      }
      i++;
      continue;
    }

    // Blockquote
    if (line.startsWith(">")) {
      const content = line.replace(/^>\s?/, "");
      blocks.push({ kind: "quote", spans: parseInline(content) });
      i++;
      continue;
    }

    // Bulleted list
    const bulletMatch = /^\s*[-*•]\s+(.*)$/.exec(line);
    if (bulletMatch) {
      blocks.push({
        kind: "listItem",
        marker: "•",
        spans: parseInline(bulletMatch[1]!),
      });
      i++;
      continue;
    }

    // Numbered list
    const numMatch = /^\s*(\d+\.)\s+(.*)$/.exec(line);
    if (numMatch) {
      blocks.push({
        kind: "listItem",
        marker: numMatch[1]!,
        spans: parseInline(numMatch[2]!),
      });
      i++;
      continue;
    }

    blocks.push({ kind: "paragraph", spans: parseInline(line) });
    i++;
  }

  return blocks;
}

function spansToHtml(spans: InlineSpan[]): string {
  return spans
    .map((sp) => {
      let out = escapeHtml(sp.text);
      if (sp.styles.includes("code")) out = `<code>${out}</code>`;
      if (sp.styles.includes("bold")) out = `<strong>${out}</strong>`;
      if (sp.styles.includes("italic")) out = `<em>${out}</em>`;
      if (sp.styles.includes("strike")) out = `<del>${out}</del>`;
      if (sp.styles.includes("link") && sp.href) {
        out = `<a href="${escapeHtml(sp.href)}">${out}</a>`;
      }
      return out;
    })
    .join("");
}

/**
 * Convert outgoing Markdown text to Matrix `org.matrix.custom.html` if it
 * contains any formatting (bold, italic, strike, code, codeblocks, quotes, lists, links).
 * Returns `undefined` for plain text messages.
 */
export function markdownToMatrixHtml(raw: string): string | undefined {
  const blocks = parseMessageBlocks(raw);
  const hasFormatting = blocks.some(
    (b) =>
      b.kind === "codeBlock" ||
      b.kind === "quote" ||
      b.kind === "listItem" ||
      (b.kind === "paragraph" &&
        b.spans.some((s) => s.styles.length > 0 && !s.styles.every((st) => st === "mention"))),
  );
  if (!hasFormatting) return undefined;

  const htmlParts: string[] = [];
  for (const b of blocks) {
    switch (b.kind) {
      case "codeBlock": {
        const cls = b.lang ? ` class="language-${escapeHtml(b.lang)}"` : "";
        htmlParts.push(`<pre><code${cls}>${escapeHtml(b.code)}</code></pre>`);
        break;
      }
      case "quote":
        htmlParts.push(`<blockquote><p>${spansToHtml(b.spans)}</p></blockquote>`);
        break;
      case "listItem":
        htmlParts.push(`<p>${escapeHtml(b.marker)} ${spansToHtml(b.spans)}</p>`);
        break;
      case "paragraph":
        htmlParts.push(`<p>${spansToHtml(b.spans)}</p>`);
        break;
      case "blank":
        break;
    }
  }
  return htmlParts.join("\n");
}
