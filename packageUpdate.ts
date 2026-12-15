//! Linux package self-update, ported from Lax Zig `src/app/updater.zig`.
//! Detects rpm / deb / AppImage installs, downloads the matching release
//! asset into `/tmp`, verifies `SHA256SUMS`, then installs with
//! `pkexec dnf` / `pkexec apt-get` (polkit GUI password) or replaces the
//! AppImage file in place.
import { createHash } from "crypto";
import { mkdir, readlink, rename, unlink, writeFile } from "fs/promises";
import * as path from "path";
import { arch, platform, run, spawn } from "process";

export const REPO = "wesleybliss/hardline";
export const MAX_PACKAGE_BYTES = 512 << 20;

export type Kind = "rpm" | "deb" | "appimage";

export type Install = {
  kind: Kind;
  /** rpm / deb: installed binary. AppImage: the `.AppImage` file. */
  path: string;
};

export type Asset = {
  name: string;
  browser_download_url: string;
};

export type FoundPackage = {
  version: string;
  package: Asset;
  sumsUrl: string;
};

type Release = {
  tag_name: string;
  draft?: boolean;
  prerelease?: boolean;
  assets?: Asset[];
};

function env(name: string): string | undefined {
  try {
    return (globalThis as { process?: { env?: Record<string, string> } }).process
      ?.env?.[name];
  } catch {
    return undefined;
  }
}

/** A binary replaced while running reads back as `/usr/bin/hardline (deleted)`. */
export function stripDeleted(p: string): string {
  const suffix = " (deleted)";
  return p.endsWith(suffix) ? p.slice(0, -suffix.length) : p;
}

function parseSemver(s: string): [number, number, number] | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)/.exec(s.trim());
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

/** `tag` (`v1.2.3` or `1.2.3`) is a higher version than `current`. */
export function isNewer(tag: string, current: string): boolean {
  const a = parseSemver(tag);
  const b = parseSemver(current);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) {
    if (a[i]! > b[i]!) return true;
    if (a[i]! < b[i]!) return false;
  }
  return false;
}

export function findAsset(assets: Asset[], name: string): Asset | null {
  return assets.find((a) => a.name === name) ?? null;
}

/**
 * The release file for this install and CPU: `hardline-1.2.3-1.x86_64.rpm`,
 * `hardline_1.2.3_amd64.deb`, `Hardline-1.2.3-linux-x86_64.AppImage`.
 */
export function pickAsset(
  kind: Kind,
  cpu: string,
  assets: Asset[],
): Asset | null {
  const ext =
    kind === "rpm" ? ".rpm" : kind === "deb" ? ".deb" : ".AppImage";
  let token: string;
  if (cpu === "x86_64") token = kind === "deb" ? "amd64" : "x86_64";
  else if (cpu === "aarch64") token = kind === "deb" ? "arm64" : "aarch64";
  else return null;

  for (const a of assets) {
    if (!a.name.endsWith(ext) || !a.name.includes(token)) continue;
    if (/[/\\]/.test(a.name) || a.name.startsWith(".")) continue;
    if (!a.browser_download_url.startsWith("https://github.com/")) continue;
    return a;
  }
  return null;
}

/** Hash from a `sha256sum` line for `name` (`<hash>  <name>` or `<hash> *<name>`). */
export function checksumFor(sums: string, name: string): string | null {
  for (const line of sums.split(/\r?\n/)) {
    const sep = line.indexOf(" ");
    if (sep < 0) continue;
    const hash = line.slice(0, sep);
    const file = line.slice(sep).replace(/^[ *]+/, "");
    if (hash.length === 64 && file === name) return hash;
  }
  return null;
}

async function owns(command: string, args: string[]): Promise<boolean> {
  try {
    const out = await run(command, args, { timeoutMs: 5000 });
    return (out.code ?? 1) === 0;
  } catch {
    return false;
  }
}

/** Where this process came from: an AppImage, or a package that owns the binary. */
export async function detectInstall(): Promise<Install | null> {
  if (platform !== "linux") return null;
  if (env("FLATPAK_ID")) return null;
  const appImage = env("APPIMAGE");
  if (appImage && appImage.length > 0) {
    return { kind: "appimage", path: appImage };
  }
  let exe: string;
  try {
    exe = stripDeleted(await readlink("/proc/self/exe"));
  } catch {
    return null;
  }
  if (await owns("rpm", ["-qf", exe])) return { kind: "rpm", path: exe };
  if (await owns("dpkg", ["-S", exe])) return { kind: "deb", path: exe };
  return null;
}

async function fetchText(url: string, maxBytes: number): Promise<string> {
  const res = await fetch(url, {
    headers: { Accept: "application/octet-stream", "User-Agent": "hardline" },
  });
  if (!res.ok) throw new Error("Download");
  const buf = new Uint8Array(await res.arrayBuffer());
  if (buf.byteLength > maxBytes) throw new Error("Download");
  return new TextDecoder().decode(buf);
}

async function fetchBytes(url: string, maxBytes: number): Promise<Uint8Array> {
  const res = await fetch(url, {
    headers: { Accept: "application/octet-stream", "User-Agent": "hardline" },
  });
  if (!res.ok) throw new Error("Download");
  const buf = new Uint8Array(await res.arrayBuffer());
  if (buf.byteLength > maxBytes) throw new Error("Download");
  return buf;
}

function sha256Hex(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/**
 * Newest GitHub release when it is newer than `currentVersion` and has the
 * package this install needs. Returns null when already current.
 */
export async function checkPackageRelease(
  kind: Kind,
  currentVersion: string,
): Promise<FoundPackage | null> {
  const body = await fetchText(
    `https://api.github.com/repos/${REPO}/releases/latest`,
    4 << 20,
  );
  const release = JSON.parse(body) as Release;
  if (release.draft || release.prerelease) return null;
  if (!isNewer(release.tag_name, currentVersion)) return null;
  const assets = release.assets ?? [];
  const pkg = pickAsset(kind, arch, assets);
  if (!pkg) throw new Error("NoPackage");
  const sums = findAsset(assets, "SHA256SUMS");
  if (!sums) throw new Error("NoChecksums");
  return {
    version: release.tag_name.replace(/^v/, ""),
    package: pkg,
    sumsUrl: sums.browser_download_url,
  };
}

async function runPackageManager(kind: Kind, file: string): Promise<void> {
  const args =
    kind === "rpm"
      ? ["dnf", "install", "-y", file]
      : ["apt-get", "install", "-y", file];
  let child;
  try {
    child = spawn("pkexec", args, { stdin: "null" });
  } catch {
    throw new Error("NoPkexec");
  }
  const result = await new Promise<{ code?: number | null }>((resolve, reject) => {
    child.on("exit", (r) => {
      if (r.error) reject(new Error(r.error));
      else resolve(r);
    });
  });
  const code = result.code ?? 1;
  if (code === 0) return;
  if (code === 126 || code === 127) throw new Error("Cancelled");
  throw new Error("InstallFailed");
}

/** Download, verify, and install `found` for this install kind. */
export async function installPackage(
  how: Install,
  found: FoundPackage,
  onInstalling?: () => void,
): Promise<void> {
  const sumsText = await fetchText(found.sumsUrl, 1 << 20);
  const want = checksumFor(sumsText, found.package.name);
  if (!want) throw new Error("Checksum");
  const bytes = await fetchBytes(found.package.browser_download_url, MAX_PACKAGE_BYTES);
  const have = sha256Hex(bytes);
  if (have.toLowerCase() !== want.toLowerCase()) throw new Error("Checksum");

  if (how.kind === "appimage") {
    const staged = `${how.path}.update`;
    try {
      await writeFile(staged, bytes);
      await rename(staged, how.path);
    } catch {
      try {
        await unlink(staged);
      } catch {
        /* ignore */
      }
      throw new Error("Write");
    }
    return;
  }

  const dir = path.join("/tmp", "hardline-update");
  const file = path.join(dir, found.package.name);
  try {
    await mkdir(dir, { recursive: true });
    await writeFile(file, bytes);
    onInstalling?.();
    await runPackageManager(how.kind, file);
  } catch (err) {
    if (err instanceof Error && /^(NoPkexec|Cancelled|InstallFailed|Checksum|Download)$/.test(err.message)) {
      throw err;
    }
    throw new Error("Write");
  } finally {
    try {
      await unlink(file);
    } catch {
      /* ignore */
    }
  }
}

export function packageFailureText(err: unknown): string {
  const code = err instanceof Error ? err.message : "";
  switch (code) {
    case "Download":
      return "Could not download the update";
    case "Checksum":
      return "The download did not match its checksum";
    case "Write":
      return "Could not save the update here";
    case "NoPkexec":
      return "pkexec is needed to install the update";
    case "Cancelled":
      return "Install cancelled";
    case "InstallFailed":
      return "The package manager failed";
    case "NoPackage":
      return "No package for this install";
    case "NoChecksums":
      return "Release is missing checksums";
    default:
      return err instanceof Error && err.message ? err.message : "The update failed";
  }
}
