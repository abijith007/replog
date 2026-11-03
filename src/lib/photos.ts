import sharp from "sharp";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { db } from "./db";
export const photoInputSchema = z.object({
  date: z.iso.date(),
  timeZone: z.string().max(100).optional(),
  view: z.enum(["Front", "Side", "Back", "Other"]),
  note: z.string().max(500),
  image: z
    .string()
    .min(1)
    .max(3 * 1024 * 1024),
});
export type PhotoMeta = {
  id: string;
  date: string;
  view: string;
  note: string;
  bytes: number;
  createdAt: string;
};
function storage() {
  const store = db();
  store.exec(
    "CREATE TABLE IF NOT EXISTS progress_photos (id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,date TEXT NOT NULL,view TEXT NOT NULL,note TEXT NOT NULL,image BLOB NOT NULL,created_at TEXT NOT NULL); CREATE INDEX IF NOT EXISTS progress_photos_owner ON progress_photos(user_id);",
  );
  return store;
}
export function listPhotos(userId: string): PhotoMeta[] {
  return storage()
    .prepare(
      "SELECT id,date,view,note,length(image) AS bytes,created_at AS createdAt FROM progress_photos WHERE user_id=? ORDER BY date DESC,created_at DESC",
    )
    .all(userId) as PhotoMeta[];
}
export async function addPhoto(
  userId: string,
  input: unknown,
  now = new Date(),
) {
  const value = photoInputSchema.parse(input);
  if (
    value.date < "2000-01-01" ||
    value.date >
      new Intl.DateTimeFormat("en-CA", {
        timeZone: value.timeZone ?? "UTC",
      }).format(now)
  )
    throw new Error("Choose a photo date from 2000 through today.");
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(value.image))
    throw new Error("Choose a valid image.");
  const source = Buffer.from(value.image, "base64");
  if (source.length > 2 * 1024 * 1024)
    throw new Error("Use an image smaller than 2 MB after resizing.");
  const metadata = await sharp(source, {
    limitInputPixels: 25_000_000,
    animated: false,
  }).metadata();
  if (!["jpeg", "png", "webp", "heif", "avif"].includes(metadata.format ?? ""))
    throw new Error("Choose a JPEG, PNG or WebP image.");
  const image = await sharp(source, {
    limitInputPixels: 25_000_000,
    animated: false,
  })
    .rotate()
    .resize(1200, 1600, { fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 82 })
    .toBuffer();
  if (image.length > 1024 * 1024)
    throw new Error("This image is too large. Choose a smaller photo.");
  const store = storage(),
    id = randomUUID();
  store
    .transaction(() => {
      const quota = store
        .prepare(
          "SELECT count(*) AS count,coalesce(sum(length(image)),0) AS bytes FROM progress_photos WHERE user_id=?",
        )
        .get(userId) as { count: number; bytes: number };
      if (quota.count >= 100 || quota.bytes + image.length > 50 * 1024 * 1024)
        throw new Error(
          "Photo storage is full (100 photos / 50 MB). Download and remove an older photo first.",
        );
      store
        .prepare("INSERT INTO progress_photos VALUES (?,?,?,?,?,?,?)")
        .run(
          id,
          userId,
          value.date,
          value.view,
          value.note,
          image,
          now.toISOString(),
        );
    })
    .immediate();
  return id;
}
export function readPhoto(userId: string, id: string) {
  return storage()
    .prepare("SELECT image FROM progress_photos WHERE user_id=? AND id=?")
    .get(userId, id) as { image: Buffer } | undefined;
}
export function deletePhoto(userId: string, id: string) {
  return (
    storage()
      .prepare("DELETE FROM progress_photos WHERE user_id=? AND id=?")
      .run(userId, id).changes > 0
  );
}
