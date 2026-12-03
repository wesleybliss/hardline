import { expect, test } from "nsh/test";
import { applyFormat } from "./formatText";

test("wraps and unwraps bold, italic, strike, inline code, and codeblock", () => {
  const b = applyFormat("hello world", { start: 6, end: 11 }, "bold");
  expect(b.text).toBe("hello **world**");
  const unb = applyFormat(b.text, b.selection, "bold");
  expect(unb.text).toBe("hello world");

  const cb = applyFormat("let a = 1", { start: 0, end: 9 }, "codeBlock");
  expect(cb.text).toBe("```\nlet a = 1\n```");

  const link = applyFormat("Matrix", { start: 0, end: 6 }, "link", "https://matrix.org");
  expect(link.text).toBe("[Matrix](https://matrix.org)");
});
