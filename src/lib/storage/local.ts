import { createHash } from "node:crypto";
import { createReadStream, existsSync, mkdirSync } from "node:fs";
import { unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Readable } from "node:stream";
import type { StorageProvider } from "./types";

/**
 * Local disk attachment storage behind StorageProvider interface.
 * Strictly guards against path traversal and stores files outside `public/`.
 */
export class LocalDiskStorageProvider implements StorageProvider {
  private readonly rootDir: string;

  constructor(rootDir?: string) {
    this.rootDir = path.resolve(rootDir ?? process.env.STORAGE_ROOT ?? "./storage/attachments");
    if (!existsSync(this.rootDir)) {
      mkdirSync(this.rootDir, { recursive: true });
    }
  }

  private resolveSafePath(key: string): string {
    const clean = key.replace(/^[/\\]+/, "");
    const resolved = path.resolve(this.rootDir, clean);
    if (!resolved.startsWith(this.rootDir + path.sep) && resolved !== this.rootDir) {
      throw new Error("Invalid storage key (path traversal blocked).");
    }
    return resolved;
  }

  async put(key: string, data: Buffer, _contentType: string) {
    const target = this.resolveSafePath(key);
    mkdirSync(path.dirname(target), { recursive: true });
    await writeFile(target, data);
    const sha256 = createHash("sha256").update(data).digest("hex");
    return { sizeBytes: data.byteLength, sha256 };
  }

  async getStream(key: string): Promise<Readable> {
    const target = this.resolveSafePath(key);
    return createReadStream(target);
  }

  async delete(key: string): Promise<void> {
    const target = this.resolveSafePath(key);
    if (existsSync(target)) {
      await unlink(target);
    }
  }

  async exists(key: string): Promise<boolean> {
    const target = this.resolveSafePath(key);
    return existsSync(target);
  }
}

export function getStorageProvider(): StorageProvider {
  const driver = process.env.STORAGE_DRIVER ?? "local";
  if (driver === "local") {
    return new LocalDiskStorageProvider();
  }
  throw new Error(`Storage driver "${driver}" is not implemented yet. Use "local" or add an S3 adapter.`);
}
