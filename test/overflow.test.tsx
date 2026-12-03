import { expect, open, test } from "nsh/test";

test("long incoming and outgoing bubbles wrap within viewport width", async () => {
  const app = await open("./OverflowFixture.tsx", {
    width: 600,
    height: 600,
    platform: "linux",
  });
  await app.wait(100);
  const text = app.texts().find((t) => t.startsWith("in=")) ?? "";
  const m = /in=(\d+)x(\d+) out=(\d+)x(\d+)/.exec(text);
  expect(m !== null).toBe(true);
  const inW = Number(m![1]);
  const inH = Number(m![2]);
  const outW = Number(m![3]);
  const outH = Number(m![4]);

  // Both bubbles must fit strictly inside the 600px viewport and wrap vertically
  expect(inW > 0 && inW <= 540).toBe(true);
  expect(inH > 50).toBe(true);
  expect(outW > 0 && outW <= 540).toBe(true);
  expect(outH > 50).toBe(true);
});
