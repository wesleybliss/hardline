import { expect, test } from "nsh/test";
import {
  markdownToMatrixHtml,
  matrixHtmlToMarkdown,
  parseMessageBlocks,
} from "./markdown";

test("parses triple-backtick codeblocks with and without language tag", () => {
  const blocks = parseMessageBlocks(
    "Before\n```ts\nconst x = 1;\nconsole.log(x);\n```\nAfter",
  );
  expect(blocks.length).toBe(3);
  expect(blocks[0]!.kind).toBe("paragraph");
  expect(blocks[1]).toEqual({
    kind: "codeBlock",
    lang: "ts",
    code: "const x = 1;\nconsole.log(x);",
  });
  expect(blocks[2]!.kind).toBe("paragraph");
});

test("parses single-line triple-backtick block", () => {
  const blocks = parseMessageBlocks("```echo hi```");
  expect(blocks).toEqual([{ kind: "codeBlock", lang: "", code: "echo hi" }]);
});

test("parses bold, italic, strike, inline code, links, and mentions", () => {
  const blocks = parseMessageBlocks(
    "**bold** *italic* ~~gone~~ `inline()` [docs](https://matrix.org) @alice:matrix.org",
  );
  expect(blocks.length).toBe(1);
  const p = blocks[0]!;
  expect(p.kind).toBe("paragraph");
  if (p.kind === "paragraph") {
    expect(p.spans.some((s) => s.text === "bold" && s.styles.includes("bold"))).toBe(true);
    expect(p.spans.some((s) => s.text === "italic" && s.styles.includes("italic"))).toBe(true);
    expect(p.spans.some((s) => s.text === "gone" && s.styles.includes("strike"))).toBe(true);
    expect(p.spans.some((s) => s.text === "inline()" && s.styles.includes("code"))).toBe(true);
    expect(
      p.spans.some(
        (s) => s.text === "docs" && s.styles.includes("link") && s.href === "https://matrix.org",
      ),
    ).toBe(true);
    expect(
      p.spans.some((s) => s.text === "@alice:matrix.org" && s.styles.includes("mention")),
    ).toBe(true);
  }
});

test("converts markdown to Matrix HTML and parses incoming Matrix HTML back", () => {
  const html = markdownToMatrixHtml("Hello **world**\n```js\n1 + 1\n```");
  expect(html).toBe(
    '<p>Hello <strong>world</strong></p>\n<pre><code class="language-js">1 + 1</code></pre>',
  );
  expect(markdownToMatrixHtml("plain text only")).toBe(undefined);

  const md = matrixHtmlToMarkdown(
    '<mx-reply><blockquote>old</blockquote></mx-reply><p><em>hi</em> <code>foo</code></p><pre><code>a &lt; b</code></pre>',
  );
  const blocks = parseMessageBlocks("", md);
  expect(blocks.some((b) => b.kind === "codeBlock" && b.code === "a < b")).toBe(true);

  const hexDecoded = matrixHtmlToMarkdown(
    "<p>Cron &#x27;oci-instance-hourly-check&#x27; failed: account&#x27;s usage</p>",
  );
  expect(hexDecoded).toBe("Cron 'oci-instance-hourly-check' failed: account's usage");
});
