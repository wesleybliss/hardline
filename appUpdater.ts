//! Keeps a packaged app current. On startup and every 30 minutes (same as Lax),
//! asks GitHub for the latest release. rpm / deb / AppImage installs use the
//! matching package (download to `/tmp`, `pkexec dnf`/`apt-get`, then restart).
//! Portable tar installs use `nsh/updater`. Dev runs and the web get nothing.
import { openUrl, signal } from "nsh";
import { Application } from "nsh/desktop";
import {
  checkForUpdate,
  downloadUpdate,
  installAndRestart,
  shellInfo,
  type AppUpdate,
} from "nsh/updater";
import {
  checkPackageRelease,
  detectInstall,
  installPackage,
  packageFailureText,
  type FoundPackage,
  type Install,
} from "./packageUpdate";

/** Same interval as Lax / Zig `check_ms` (30 minutes). */
export const checkMs = 30 * 60 * 1000;

export type UpdatePhase =
  | "available"
  | "downloading"
  | "installing"
  | "failed"
  | "restart";

export type AppUpdateState = {
  phase: UpdatePhase;
  version: string;
  message: string;
};

export type UpdateCheckResult = "found" | "current" | "failed" | "unsupported";

function envFlag(name: string): boolean {
  try {
    return !!(globalThis as { process?: { env?: Record<string, string> } }).process
      ?.env?.[name];
  } catch {
    return false;
  }
}

/** Current announced update, or null when none / cleared. */
export const appUpdate = signal<AppUpdateState | null>(null);

/** Result of a user-initiated check; consumed by the toast announcer. */
export const updateCheck = signal<UpdateCheckResult | null>(null);

let pendingNsh: AppUpdate | null = null;
let pendingPkg: FoundPackage | null = null;
let installHow: Install | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
let checking = false;
let started = false;
let detected: Install | null | undefined;

function dbg(...args: unknown[]) {
  if (envFlag("HARDLINE_DEBUG")) console.log("update:", ...args);
}

function setPhase(phase: UpdatePhase, version: string, message = "") {
  appUpdate.set({ phase, version, message });
}

async function howInstalled(): Promise<Install | null> {
  if (detected !== undefined) return detected;
  detected = await detectInstall();
  if (detected) dbg("installed as", detected.kind, detected.path);
  else dbg("not a package install");
  return detected;
}

function currentVersion(): string {
  return shellInfo().version ?? "0.0.0";
}

/** One check. `manual`: report the outcome via `updateCheck` for a toast. */
export async function checkNow(manual = false): Promise<void> {
  if (envFlag("HARDLINE_NO_UPDATE")) {
    if (manual) updateCheck.set("unsupported");
    return;
  }
  if (checking) return;
  checking = true;
  try {
    const how = await howInstalled();
    if (how) {
      installHow = how;
      try {
        const found = await checkPackageRelease(how.kind, currentVersion());
        if (!found) {
          pendingPkg = null;
          pendingNsh = null;
          const cur = appUpdate();
          if (cur?.phase === "available") appUpdate.set(null);
          if (manual) updateCheck.set("current");
          dbg("up to date");
          return;
        }
        pendingPkg = found;
        pendingNsh = null;
        setPhase("available", found.version);
        if (manual) updateCheck.set("found");
        dbg("available", found.version, how.kind, found.package.name);
        return;
      } catch (err) {
        dbg("package check failed", err);
        if (manual) updateCheck.set("failed");
        return;
      }
    }

    const found = await checkForUpdate();
    if (!found) {
      pendingNsh = null;
      pendingPkg = null;
      const cur = appUpdate();
      if (cur?.phase === "available") appUpdate.set(null);
      if (manual) updateCheck.set("current");
      dbg("up to date");
      return;
    }
    pendingNsh = found;
    pendingPkg = null;
    setPhase("available", found.version);
    if (manual) updateCheck.set("found");
    dbg("available", found.version, "canInstall=", found.canInstall);
  } catch (err) {
    dbg("check failed", err);
    if (manual) updateCheck.set("failed");
  } finally {
    checking = false;
  }
}

/** Download and install the announced update. */
export async function applyUpdate(): Promise<void> {
  const cur = appUpdate();
  if (!cur || cur.phase === "downloading" || cur.phase === "installing" || cur.phase === "restart") {
    return;
  }

  if (pendingPkg && installHow) {
    const found = pendingPkg;
    const how = installHow;
    setPhase("downloading", found.version);
    try {
      await installPackage(how, found, () => setPhase("installing", found.version));
      setPhase("restart", found.version);
      Application.restart();
    } catch (err) {
      dbg("package install failed", err);
      setPhase("failed", found.version, packageFailureText(err));
    }
    return;
  }

  const update = pendingNsh;
  if (!update) return;

  if (!update.canInstall) {
    try {
      await openUrl(update.url);
    } catch (err) {
      dbg("openUrl failed", err);
      setPhase("failed", update.version, "Could not open the download page");
    }
    return;
  }

  setPhase("downloading", update.version);
  try {
    await downloadUpdate();
    setPhase("installing", update.version);
    setPhase("restart", update.version);
    await installAndRestart();
  } catch (err) {
    dbg("install failed", err);
    const message =
      err instanceof Error && err.message
        ? err.message
        : "The update failed";
    setPhase("failed", update.version, message);
  }
}

/** Start the periodic checker. Idempotent. */
export function startUpdater(): void {
  if (started) return;
  started = true;
  if (envFlag("HARDLINE_NO_UPDATE")) {
    dbg("HARDLINE_NO_UPDATE: updates are off");
    return;
  }
  void checkNow(false);
  timer = setInterval(() => {
    void checkNow(false);
  }, checkMs);
}

/** Stop the periodic checker. */
export function stopUpdater(): void {
  if (timer != null) {
    clearInterval(timer);
    timer = null;
  }
  started = false;
}

/** Toast text for a consumed `updateCheck` result. */
export function updateCheckToast(result: UpdateCheckResult, version?: string): string {
  switch (result) {
    case "found":
      return version
        ? `Hardline v${version} is available: click the arrow above your avatar`
        : "An update is available";
    case "current":
      return "Hardline is up to date";
    case "failed":
      return "Could not check for updates";
    case "unsupported":
      return "This install of Hardline does not update itself";
  }
}
