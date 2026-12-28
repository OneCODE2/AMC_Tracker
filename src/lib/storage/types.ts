import type { Readable } from "node:stream";

export interface StorageProvider {
  put(
    key: string,
    data: Buffer,
    contentType: string,
  ): Promise<{ sizeBytes: number; sha256: string }>;
  getStream(key: string): Promise<Readable>;
  delete(key: string): Promise<void>;
  exists(key: string): Promise<boolean>;
}
