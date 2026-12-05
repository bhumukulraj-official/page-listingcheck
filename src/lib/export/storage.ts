import { randomBytes } from "node:crypto";
import {
  chmod,
  lstat,
  mkdir,
  readdir,
  readFile,
  rename,
  unlink,
  writeFile,
} from "node:fs/promises";
import path from "node:path";
import { getAppEnv } from "../foundations/env";
import { AppError } from "../foundations/errors";

export interface ExportStorage {
  write(fileKey: string, bytes: Buffer): Promise<void>;
  read(fileKey: string): Promise<Buffer>;
  delete(fileKey: string): Promise<boolean>;
}

// Opaque two-segment key: <businessId>/<exportBatchId>.(csv|json)
// Never accepts user-supplied filenames, "..", drive letters, or control characters.
const SAFE_FILE_KEY_REGEX = /^[A-Za-z0-9_-]{4,64}\/[A-Za-z0-9_-]{6,64}\.(csv|json)$/;

export function isValidExportFileKey(fileKey: string): boolean {
  return SAFE_FILE_KEY_REGEX.test(fileKey);
}

export function buildOpaqueFileKey(
  businessId: string,
  exportBatchId: string,
  format: "csv" | "json",
): string {
  const key = `${businessId}/${exportBatchId}.${format}`;
  if (!isValidExportFileKey(key)) {
    throw new AppError("VALIDATION_ERROR", "Export storage key contains unsafe characters.");
  }
  return key;
}

export function resolveSafeStoragePath(rootDir: string, fileKey: string): string {
  if (!isValidExportFileKey(fileKey)) {
    throw new AppError("VALIDATION_ERROR", "Invalid export storage key.");
  }
  const resolvedRoot = path.resolve(rootDir);
  // Guard against misconfiguration placing private exports inside Next.js public/ static folder.
  const segments = resolvedRoot.split(path.sep);
  if (segments.includes("public")) {
    throw new AppError(
      "CONFIG_INCOMPLETE",
      "EXPORT_STORAGE_DIR must not point inside a public/ directory.",
    );
  }
  const resolvedTarget = path.resolve(resolvedRoot, fileKey);
  if (!resolvedTarget.startsWith(`${resolvedRoot}${path.sep}`)) {
    throw new AppError("FORBIDDEN", "Export storage path escapes configured root.");
  }
  return resolvedTarget;
}

async function assertNotSymlinkIfExists(targetPath: string): Promise<void> {
  try {
    const stat = await lstat(targetPath);
    if (stat.isSymbolicLink()) {
      throw new AppError("FORBIDDEN", "Symlinks are not permitted inside export storage.");
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException)?.code === "ENOENT") {
      return;
    }
    throw error;
  }
}

/**
 * DG-09 private directory export storage:
 * - Directory created with mode 0700 (owner read/write/exec only).
 * - Files written atomically via temp file (mode 0600) + rename; cleaned up on write failure.
 * - Rejects symlinks, traversal, invalid keys, and public/ paths.
 */
export class PrivateDirExportStorage implements ExportStorage {
  private readonly rootDir: string;

  constructor(rootDir?: string) {
    this.rootDir = path.resolve(rootDir ?? getAppEnv().EXPORT_STORAGE_DIR);
  }

  async write(fileKey: string, bytes: Buffer): Promise<void> {
    const targetPath = resolveSafeStoragePath(this.rootDir, fileKey);
    const parentDir = path.dirname(targetPath);

    await mkdir(this.rootDir, { recursive: true, mode: 0o700 });
    await chmod(this.rootDir, 0o700);
    await assertNotSymlinkIfExists(this.rootDir);

    await mkdir(parentDir, { recursive: true, mode: 0o700 });
    await chmod(parentDir, 0o700);
    await assertNotSymlinkIfExists(parentDir);

    const tempPath = `${targetPath}.tmp-${randomBytes(8).toString("hex")}`;
    try {
      await writeFile(tempPath, bytes, { mode: 0o600, flag: "wx" });
      await chmod(tempPath, 0o600);
      await rename(tempPath, targetPath);
    } catch (error) {
      await unlink(tempPath).catch(() => undefined);
      throw error;
    }
  }

  async read(fileKey: string): Promise<Buffer> {
    const targetPath = resolveSafeStoragePath(this.rootDir, fileKey);
    const parentDir = path.dirname(targetPath);
    await assertNotSymlinkIfExists(this.rootDir);
    await assertNotSymlinkIfExists(parentDir);
    await assertNotSymlinkIfExists(targetPath);

    try {
      return await readFile(targetPath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException)?.code === "ENOENT") {
        throw new AppError("NOT_FOUND", "Export file is no longer available in storage.");
      }
      throw error;
    }
  }

  async delete(fileKey: string): Promise<boolean> {
    const targetPath = resolveSafeStoragePath(this.rootDir, fileKey);
    await assertNotSymlinkIfExists(targetPath);
    try {
      await unlink(targetPath);
      return true;
    } catch (error) {
      if ((error as NodeJS.ErrnoException)?.code === "ENOENT") {
        return false;
      }
      throw error;
    }
  }

  /**
   * Removes orphaned `.tmp-*` files left behind if a process crashed mid-write.
   */
  async purgeStaleTempFiles(maxAgeMs = 60 * 60 * 1000, nowMs = Date.now()): Promise<number> {
    let removed = 0;
    let tenantDirs: string[];
    try {
      tenantDirs = await readdir(this.rootDir);
    } catch (error) {
      if ((error as NodeJS.ErrnoException)?.code === "ENOENT") return 0;
      throw error;
    }

    for (const dirName of tenantDirs) {
      const dirPath = path.join(this.rootDir, dirName);
      const dirStat = await lstat(dirPath).catch(() => null);
      if (!dirStat || !dirStat.isDirectory() || dirStat.isSymbolicLink()) continue;

      const entries = await readdir(dirPath);
      for (const entry of entries) {
        if (!entry.includes(".tmp-")) continue;
        const entryPath = path.join(dirPath, entry);
        const stat = await lstat(entryPath).catch(() => null);
        if (!stat || stat.isSymbolicLink() || !stat.isFile()) continue;
        if (nowMs - stat.mtimeMs >= maxAgeMs) {
          await unlink(entryPath).catch(() => undefined);
          removed += 1;
        }
      }
    }
    return removed;
  }
}

export function createDefaultExportStorage(): ExportStorage {
  return new PrivateDirExportStorage();
}
