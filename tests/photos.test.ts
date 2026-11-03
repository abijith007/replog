import { beforeAll, afterAll, describe, it, expect } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
const dir = mkdtempSync(join(tmpdir(), "replog-photos-"));
process.env.DATABASE_PATH = join(dir, "photos.db");
const { db } = await import("../src/lib/db");
const { addPhoto, listPhotos, readPhoto, deletePhoto } =
  await import("../src/lib/photos");
let image: string;
beforeAll(async () => {
  const store = db();
  for (const id of ["owner-a", "owner-b"])
    store
      .prepare(
        "INSERT INTO users (id,name,email,password,created_at) VALUES (?,?,?,?,?)",
      )
      .run(
        id,
        id,
        `${id}@test.local`,
        "unused-test-password",
        new Date().toISOString(),
      );
  image = (
    await sharp({
      create: { width: 160, height: 200, channels: 3, background: "#e4894d" },
    })
      .withMetadata({ exif: { IFD0: { Artist: "Private photographer" } } })
      .jpeg()
      .toBuffer()
  ).toString("base64");
});
afterAll(() => {
  db().close();
  rmSync(dir, { recursive: true, force: true });
});
describe("private photo storage", () => {
  it("stores re-encoded JPEGs without EXIF and restricts reads/deletes to the owning account", async () => {
    const id = await addPhoto("owner-a", {
      date: "2026-01-05",
      view: "Front",
      note: "Private progress",
      image,
    });
    expect(listPhotos("owner-a")[0]).toMatchObject({
      id,
      note: "Private progress",
    });
    expect(listPhotos("owner-b")).toEqual([]);
    expect(readPhoto("owner-b", id)).toBeUndefined();
    expect(deletePhoto("owner-b", id)).toBe(false);
    const metadata = await sharp(readPhoto("owner-a", id)!.image).metadata();
    expect(metadata.format).toBe("jpeg");
    expect(metadata.exif).toBeUndefined();
    expect(deletePhoto("owner-a", id)).toBe(true);
    expect(readPhoto("owner-a", id)).toBeUndefined();
  });
  it("rejects malformed files, impossible metadata and oversized source payloads", async () => {
    await expect(
      addPhoto("owner-a", {
        date: "2026-01-05",
        view: "Front",
        note: "",
        image: "not-an-image",
      }),
    ).rejects.toThrow();
    await expect(
      addPhoto("owner-a", {
        date: "2099-01-05",
        view: "Front",
        note: "",
        image,
      }),
    ).rejects.toThrow();
    await expect(
      addPhoto("owner-a", {
        date: "2026-01-05",
        view: "invalid",
        note: "",
        image,
      }),
    ).rejects.toThrow();
    await expect(
      addPhoto("owner-a", {
        date: "2026-01-05",
        view: "Front",
        note: "",
        image: "A".repeat(3 * 1024 * 1024),
      }),
    ).rejects.toThrow();
  });
});
