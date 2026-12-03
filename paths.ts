import { mkdir } from "fs/promises";
import * as os from "os";
import * as path from "path";
import process from "process";

export type AppPaths = {
  configRoot: string;
  cacheRoot: string;
  ensureConfigDir(): Promise<void>;
  ensureCacheDir(): Promise<void>;
  configFile(name: string): string;
  cacheFile(name: string): string;
};

function env(name: string): string | undefined {
  try {
    return process.env?.[name] || undefined;
  } catch {
    return undefined;
  }
}

export function homeDir(): string {
  return env("HOME") || env("USERPROFILE") || os.homedir?.() || ".";
}

export function createAppPaths(): AppPaths {
  const home = homeDir();
  const xdgConfig = env("XDG_CONFIG_HOME");
  const xdgCache = env("XDG_CACHE_HOME");
  const configRoot = path.join(
    xdgConfig && xdgConfig.length > 0 ? xdgConfig : path.join(home, ".config"),
    "hardline",
  );
  const cacheRoot = path.join(
    xdgCache && xdgCache.length > 0 ? xdgCache : path.join(home, ".cache"),
    "hardline",
  );

  return {
    configRoot,
    cacheRoot,
    async ensureConfigDir() {
      await mkdir(configRoot, { recursive: true });
    },
    async ensureCacheDir() {
      await mkdir(cacheRoot, { recursive: true });
      await mkdir(path.join(cacheRoot, "images"), { recursive: true });
      await mkdir(path.join(cacheRoot, "pending"), { recursive: true });
      await mkdir(path.join(cacheRoot, "pasted"), { recursive: true });
    },
    configFile(name: string) {
      return path.join(configRoot, name);
    },
    cacheFile(name: string) {
      return path.join(cacheRoot, name);
    },
  };
}
