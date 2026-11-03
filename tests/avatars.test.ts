import { afterAll, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
const directory = mkdtempSync(join(tmpdir(), "replog-avatar-"));
process.env.DATABASE_PATH = join(directory, "avatar.db");
const { db } = await import("../src/lib/db");
const { saveAvatar, readAvatar, removeAvatar } =
  await import("../src/lib/avatars");
for (const id of ["owner-a", "owner-b"])
  db()
    .prepare(
      "INSERT INTO users (id,name,email,password,created_at) VALUES (?,?,?,?,?)",
    )
    .run(id, id, `${id}@test.local`, "unused", new Date().toISOString());
afterAll(() => {
  db().close();
  rmSync(directory, { recursive: true, force: true });
});

it("stores one square JPEG per owner, strips metadata and replaces without affecting another account", async () => {
  const source = await sharp({
    create: { width: 900, height: 1200, channels: 3, background: "#a86644" },
  })
    .withMetadata({ exif: { IFD0: { Artist: "Private photographer" } } })
    .jpeg()
    .toBuffer();
  const first = await saveAvatar("owner-a", source.toString("base64"));
  const stored = readAvatar("owner-a")!;
  const meta = await sharp(stored.image).metadata();
  expect(meta).toMatchObject({ format: "jpeg", width: 512, height: 512 });
  expect(meta.exif).toBeUndefined();
  expect(meta.icc).toBeUndefined();
  expect(stored.version).toBe(first);
  expect(readAvatar("owner-b")).toBeUndefined();
  const second = await saveAvatar("owner-a", source.toString("base64"));
  expect(second).not.toBe(first);
  expect(db().prepare("SELECT COUNT(*) AS n FROM avatars").get()).toEqual({
    n: 1,
  });
  removeAvatar("owner-b");
  expect(readAvatar("owner-a")?.version).toBe(second);
  removeAvatar("owner-a");
  expect(readAvatar("owner-a")).toBeUndefined();
});

it("rejects invalid, excessive and unsupported images without replacing a valid avatar", async () => {
  const source = await sharp({
    create: { width: 20, height: 20, channels: 3, background: "#ff8844" },
  })
    .png()
    .toBuffer();
  const version = await saveAvatar("owner-a", source.toString("base64"));
  for (const value of [
    null,
    "",
    "not base64!",
    "a".repeat(4 * 1024 * 1024 + 1),
    Buffer.from("not an image").toString("base64"),
    Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"/>',
    ).toString("base64"),
  ])
    await expect(saveAvatar("owner-a", value)).rejects.toThrow();
  expect(readAvatar("owner-a")?.version).toBe(version);
  expect(db().pragma("integrity_check", { simple: true })).toBe("ok");
});
