import { mkdir, readFile, writeFile } from "fs/promises";
import * as path from "path";
import type { PickedFile } from "nsh";
import { run } from "process";
import { bytesToDataUrl } from "../imageCache";
import type { AppPaths } from "../paths";

export const MAX_PENDING_FILES = 10;
export const MAX_UPLOAD_BYTES = 8 << 20;

export type PendingAttachment = {
  id: string;
  name: string;
  mimetype: string;
  size: number;
  isImage: boolean;
  /** Preview data URL for images so thumbnails render immediately in the composer. */
  previewUrl?: string;
  /** Local staged path on disk (or original readable path). */
  localPath?: string;
  /** Raw bytes kept in memory if file came directly from picker/clipboard. */
  bytes?: Uint8Array;
};

const EXT_TO_MIME: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  bmp: "image/bmp",
  svg: "image/svg+xml",
  pdf: "application/pdf",
  txt: "text/plain",
  md: "text/markdown",
  json: "application/json",
  zip: "application/zip",
  mp4: "video/mp4",
  mp3: "audio/mpeg",
  ogg: "audio/ogg",
  m4a: "audio/mp4",
};

export function guessMime(filename: string, fallback = "application/octet-stream"): string {
  const dot = filename.lastIndexOf(".");
  if (dot >= 0) {
    const ext = filename.slice(dot + 1).toLowerCase();
    if (EXT_TO_MIME[ext]) return EXT_TO_MIME[ext]!;
  }
  return fallback;
}

export function isImageFile(filename: string, mimetype: string): boolean {
  return (
    mimetype.startsWith("image/") ||
    /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(filename)
  );
}

export function fileUrlToPath(uri: string): string | null {
  if (!uri.startsWith("file:")) return null;
  try {
    let p = decodeURIComponent(uri.replace(/^file:\/\//, ""));
    if (p.startsWith("localhost/")) p = p.slice("localhost".length);
    if (!p.startsWith("/")) p = `/${p}`;
    return p;
  } catch {
    return null;
  }
}

export function basename(p: string): string {
  const i = Math.max(p.lastIndexOf("/"), p.lastIndexOf("\\"));
  return i >= 0 ? p.slice(i + 1) : p;
}

let seq = 1;
function makeId(): string {
  return `att_${Date.now()}_${seq++}`;
}

export async function stageDroppedUris(
  paths: AppPaths,
  current: PendingAttachment[],
  uris: string[],
): Promise<{ next: PendingAttachment[]; skipped: number }> {
  const next = [...current];
  let skipped = 0;
  try {
    await paths.ensureCacheDir();
    const dir = path.join(paths.cacheRoot, "pending");
    await mkdir(dir, { recursive: true });
    for (const uri of uris) {
      if (next.length >= MAX_PENDING_FILES) break;
      const src = fileUrlToPath(uri);
      if (!src) {
        skipped++;
        continue;
      }
      const name = basename(src);
      const safe = `${Date.now()}-${name.replace(/[/\\?%*:|"<>]/g, "_")}`;
      const dest = path.join(dir, safe);
      try {
        const out = await run("cp", ["-f", src, dest], { timeoutMs: 30000 });
        if ((out.code ?? 1) !== 0) {
          skipped++;
          continue;
        }
        const bytes = await readFile(dest);
        if (bytes.length > MAX_UPLOAD_BYTES) {
          skipped++;
          continue;
        }
        const mimetype = guessMime(name);
        const image = isImageFile(name, mimetype);
        next.push({
          id: makeId(),
          name,
          mimetype,
          size: bytes.length,
          isImage: image,
          localPath: dest,
          bytes,
          previewUrl: image ? bytesToDataUrl(mimetype, bytes) : undefined,
        });
      } catch {
        skipped++;
      }
    }
  } catch {
    skipped += uris.length;
  }
  return { next, skipped };
}

export async function stagePickedFiles(
  paths: AppPaths,
  current: PendingAttachment[],
  picked: PickedFile[],
): Promise<{ next: PendingAttachment[]; skipped: number }> {
  const next = [...current];
  let skipped = 0;
  try {
    await paths.ensureCacheDir();
    const dir = path.join(paths.cacheRoot, "pending");
    await mkdir(dir, { recursive: true });
    for (const f of picked) {
      if (next.length >= MAX_PENDING_FILES) break;
      if (f.status !== "read" || !f.file) {
        skipped++;
        continue;
      }
      try {
        const bytes = new Uint8Array(await f.file.arrayBuffer());
        if (bytes.length === 0 || bytes.length > MAX_UPLOAD_BYTES) {
          skipped++;
          continue;
        }
        const name = f.name || "file";
        const mimetype = f.file.type || guessMime(name);
        const image = isImageFile(name, mimetype);
        const safe = `${Date.now()}-${name.replace(/[/\\?%*:|"<>]/g, "_")}`;
        const dest = path.join(dir, safe);
        await writeFile(dest, bytes).catch(() => undefined);
        next.push({
          id: makeId(),
          name,
          mimetype,
          size: bytes.length,
          isImage: image,
          localPath: dest,
          bytes,
          previewUrl: image ? bytesToDataUrl(mimetype, bytes) : undefined,
        });
      } catch {
        skipped++;
      }
    }
  } catch {
    skipped += picked.length;
  }
  return { next, skipped };
}

export async function stagePastedFiles(
  paths: AppPaths,
  current: PendingAttachment[],
  files: File[],
  uris: string[],
): Promise<{ next: PendingAttachment[]; skipped: number }> {
  let { next, skipped } = await stageDroppedUris(paths, current, uris);
  try {
    await paths.ensureCacheDir();
    const dir = path.join(paths.cacheRoot, "pasted");
    await mkdir(dir, { recursive: true });
    for (const f of files) {
      if (next.length >= MAX_PENDING_FILES) break;
      try {
        const bytes = new Uint8Array(await f.arrayBuffer());
        if (bytes.length === 0 || bytes.length > MAX_UPLOAD_BYTES) {
          skipped++;
          continue;
        }
        const mimetype = f.type || "image/png";
        const ext = mimetype.split("/")[1]?.replace(/[^a-z0-9]/gi, "") || "png";
        const name = f.name || `pasted-image-${Date.now()}.${ext}`;
        const image = isImageFile(name, mimetype);
        const dest = path.join(dir, `${Date.now()}-${name.replace(/[/\\?%*:|"<>]/g, "_")}`);
        await writeFile(dest, bytes).catch(() => undefined);
        next.push({
          id: makeId(),
          name,
          mimetype,
          size: bytes.length,
          isImage: image,
          localPath: dest,
          bytes,
          previewUrl: image ? bytesToDataUrl(mimetype, bytes) : undefined,
        });
      } catch {
        skipped++;
      }
    }
  } catch {
    skipped += files.length;
  }
  return { next, skipped };
}

export async function readPendingBytes(att: PendingAttachment): Promise<Uint8Array | null> {
  if (att.bytes && att.bytes.length > 0) return att.bytes;
  if (att.localPath) {
    try {
      return await readFile(att.localPath);
    } catch {
      return null;
    }
  }
  return null;
}
