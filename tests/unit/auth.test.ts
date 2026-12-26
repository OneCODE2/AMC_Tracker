import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "@/lib/password";
import { createSessionToken, verifySessionToken } from "@/lib/session";
import { LocalDiskStorageProvider } from "@/lib/storage/local";

describe("password hashing", () => {
  it("hashes with unique random salt and verifies accurately", () => {
    const h1 = hashPassword("StrongPass!123");
    const h2 = hashPassword("StrongPass!123");
    expect(h1).not.toBe(h2);
    expect(verifyPassword("StrongPass!123", h1)).toBe(true);
    expect(verifyPassword("WrongPass!123", h1)).toBe(false);
    expect(verifyPassword("StrongPass!123", "bad-hash")).toBe(false);
  });

  it("rejects passwords shorter than 8 characters", () => {
    expect(() => hashPassword("short")).toThrow();
  });
});

describe("session tokens", () => {
  const sample = {
    userId: "11111111-1111-4111-8111-111111111111",
    companyId: "22222222-2222-4222-8222-222222222222",
    email: "admin@example.com",
  };

  it("signs and verifies a valid token", () => {
    const token = createSessionToken(sample, 1);
    const verified = verifySessionToken(token);
    expect(verified).not.toBeNull();
    expect(verified?.userId).toBe(sample.userId);
    expect(verified?.companyId).toBe(sample.companyId);
  });

  it("rejects tampered tokens", () => {
    const token = createSessionToken(sample, 1);
    const [payload, sig] = token.split(".");
    const tampered = `${payload}a.${sig}`;
    expect(verifySessionToken(tampered)).toBeNull();
    expect(verifySessionToken(`${payload}.${sig}x`)).toBeNull();
  });

  it("rejects malformed or missing tokens", () => {
    expect(verifySessionToken(null)).toBeNull();
    expect(verifySessionToken("")).toBeNull();
    expect(verifySessionToken("not-a-token")).toBeNull();
  });
});

describe("LocalDiskStorageProvider", () => {
  it("stores, checks existence, deletes, and blocks path traversal", async () => {
    const tmp = mkdtempSync(path.join(os.tmpdir(), "oclp-storage-test-"));
    try {
      const storage = new LocalDiskStorageProvider(tmp);
      const data = Buffer.from("hello-attachment");
      const meta = await storage.put("wh-01/report.txt", data, "text/plain");
      expect(meta.sizeBytes).toBe(data.byteLength);
      expect(meta.sha256).toHaveLength(64);
      expect(await storage.exists("wh-01/report.txt")).toBe(true);

      await expect(storage.put("../../etc/passwd", data, "text/plain")).rejects.toThrow(/traversal/i);

      await storage.delete("wh-01/report.txt");
      expect(await storage.exists("wh-01/report.txt")).toBe(false);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});
