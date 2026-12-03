import { mkdir, readdir, readFile, rename, stat, unlink, writeFile } from "fs/promises";
import * as path from "path";
import type { AppPaths } from "./paths";

const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_CACHE_BYTES = 8 << 20;

const memDataUrls = new Map<string, string>();

export function bytesToDataUrl(mime: string, bytes: Uint8Array): string {
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    const slice = bytes.subarray(i, Math.min(i + chunk, bytes.length));
    for (let j = 0; j < slice.length; j++) {
      bin += String.fromCharCode(slice[j]!);
    }
  }
  return `data:${mime || "application/octet-stream"};base64,${btoa(bin)}`;
}

export function getMemImageUrl(key: string): string | null {
  return memDataUrls.get(key) ?? null;
}

export function setMemImageUrl(key: string, dataUrl: string): void {
  if (memDataUrls.size > 250) {
    const first = memDataUrls.keys().next().value;
    if (first) memDataUrls.delete(first);
  }
  memDataUrls.set(key, dataUrl);
}

async function sha256Hex16(key: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(key).buffer as ArrayBuffer,
  );
  const bytes = new Uint8Array(digest).subarray(0, 16);
  let hex = "";
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i]!.toString(16).padStart(2, "0");
  }
  return hex;
}

async function imagesDir(paths: AppPaths): Promise<string> {
  const dir = path.join(paths.cacheRoot, "images");
  await mkdir(dir, { recursive: true });
  return dir;
}

export async function diskImageGet(
  paths: AppPaths,
  key: string,
): Promise<Uint8Array | null> {
  try {
    const dir = await imagesDir(paths);
    const name = await sha256Hex16(key);
    const bytes = await readFile(path.join(dir, name));
    if (bytes.length > MAX_CACHE_BYTES) return null;
    return bytes;
  } catch {
    return null;
  }
}

async function sweep(dir: string): Promise<void> {
  const now = Date.now();
  try {
    const names = await readdir(dir);
    for (const name of names) {
      try {
        const st = await stat(path.join(dir, name));
        const mtime = st.mtimeMs ?? 0;
        if (now - mtime > MAX_AGE_MS) {
          await unlink(path.join(dir, name));
        }
      } catch {
        /* ignore */
      }
    }
  } catch {
    /* ignore */
  }
}

export async function diskImagePut(
  paths: AppPaths,
  key: string,
  bytes: Uint8Array,
): Promise<void> {
  try {
    if (bytes.length > MAX_CACHE_BYTES) return;
    const dir = await imagesDir(paths);
    const name = await sha256Hex16(key);
    const dest = path.join(dir, name);
    const tmp = `${dest}.tmp`;
    await writeFile(tmp, bytes);
    await rename(tmp, dest);
    void sweep(dir);
  } catch {
    /* best effort */
  }
}
