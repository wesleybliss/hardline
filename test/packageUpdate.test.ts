import { expect, test } from "nsh/test";
import {
  checksumFor,
  findAsset,
  isNewer,
  pickAsset,
  stripDeleted,
  type Asset,
} from "../packageUpdate";

test("newer versions only", () => {
  expect(isNewer("v0.3.0", "0.2.0")).toBe(true);
  expect(isNewer("0.2.1", "0.2.0")).toBe(true);
  expect(isNewer("v1.0.0", "0.9.9")).toBe(true);
  expect(isNewer("v0.10.0", "0.9.0")).toBe(true);
  expect(isNewer("v0.2.0", "0.2.0")).toBe(false);
  expect(isNewer("v0.1.9", "0.2.0")).toBe(false);
  expect(isNewer("nightly", "0.2.0")).toBe(false);
});

test("the package for this install and CPU", () => {
  const assets: Asset[] = [
    {
      name: "Hardline-0.3.0-linux-x86_64.zip",
      browser_download_url:
        "https://github.com/x/y/releases/download/v0.3.0/Hardline-0.3.0-linux-x86_64.zip",
    },
    {
      name: "hardline-0.3.0-1.x86_64.rpm",
      browser_download_url:
        "https://github.com/x/y/releases/download/v0.3.0/hardline-0.3.0-1.x86_64.rpm",
    },
    {
      name: "hardline-0.3.0-1.aarch64.rpm",
      browser_download_url:
        "https://github.com/x/y/releases/download/v0.3.0/hardline-0.3.0-1.aarch64.rpm",
    },
    {
      name: "hardline_0.3.0_amd64.deb",
      browser_download_url:
        "https://github.com/x/y/releases/download/v0.3.0/hardline_0.3.0_amd64.deb",
    },
    {
      name: "hardline_0.3.0_arm64.deb",
      browser_download_url:
        "https://github.com/x/y/releases/download/v0.3.0/hardline_0.3.0_arm64.deb",
    },
    {
      name: "Hardline-0.3.0-linux-aarch64.AppImage",
      browser_download_url:
        "https://github.com/x/y/releases/download/v0.3.0/Hardline-0.3.0-linux-aarch64.AppImage",
    },
  ];
  expect(pickAsset("rpm", "x86_64", assets)?.name).toBe("hardline-0.3.0-1.x86_64.rpm");
  expect(pickAsset("rpm", "aarch64", assets)?.name).toBe("hardline-0.3.0-1.aarch64.rpm");
  expect(pickAsset("deb", "x86_64", assets)?.name).toBe("hardline_0.3.0_amd64.deb");
  expect(pickAsset("deb", "aarch64", assets)?.name).toBe("hardline_0.3.0_arm64.deb");
  expect(pickAsset("appimage", "x86_64", assets)).toBe(null);
  expect(pickAsset("appimage", "aarch64", assets)?.name).toBe(
    "Hardline-0.3.0-linux-aarch64.AppImage",
  );
  expect(pickAsset("rpm", "riscv64", assets)).toBe(null);
});

test("assets with odd names or hosts are skipped", () => {
  const evil: Asset[] = [
    {
      name: "../hardline-x86_64.rpm",
      browser_download_url: "https://github.com/x/y/a.rpm",
    },
    {
      name: "hardline-x86_64.rpm",
      browser_download_url: "https://evil.example/a.rpm",
    },
    {
      name: "hardline-x86_64.rpm",
      browser_download_url: "http://github.com/a.rpm",
    },
  ];
  expect(pickAsset("rpm", "x86_64", evil)).toBe(null);
});

test("checksum lines", () => {
  const hash = "a".repeat(64);
  const other = "b".repeat(64);
  const sums = `${hash}  hardline-0.3.0-1.x86_64.rpm\n${other} *hardline_0.3.0_amd64.deb\n`;
  expect(checksumFor(sums, "hardline-0.3.0-1.x86_64.rpm")).toBe(hash);
  expect(checksumFor(sums, "hardline_0.3.0_amd64.deb")).toBe(other);
  expect(checksumFor(sums, "hardline")).toBe(null);
  expect(checksumFor("short  hardline\n", "hardline")).toBe(null);
});

test("a replaced binary loses its suffix", () => {
  expect(stripDeleted("/usr/bin/hardline (deleted)")).toBe("/usr/bin/hardline");
  expect(stripDeleted("/usr/bin/hardline")).toBe("/usr/bin/hardline");
});

test("findAsset matches by name", () => {
  const assets: Asset[] = [
    {
      name: "SHA256SUMS",
      browser_download_url: "https://github.com/a/b/releases/download/v0.3.0/SHA256SUMS",
    },
  ];
  expect(findAsset(assets, "SHA256SUMS")).not.toBe(null);
  expect(findAsset(assets, "nope")).toBe(null);
});
