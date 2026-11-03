import sharp from "sharp";
import { randomUUID } from "node:crypto";
import { db } from "./db";

export function readAvatar(userId: string) {
  return db()
    .prepare("SELECT image,version FROM avatars WHERE user_id=?")
    .get(userId) as { image: Buffer; version: string } | undefined;
}

export async function saveAvatar(userId: string, input: unknown) {
  if (
    typeof input !== "string" ||
    !input.length ||
    input.length > 4 * 1024 * 1024 ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(input)
  )
    throw new Error("Choose a valid photo smaller than 3 MB after resizing.");
  const source = Buffer.from(input, "base64");
  if (source.length > 3 * 1024 * 1024)
    throw new Error("Choose a smaller photo.");
  let image: Buffer;
  try {
    const metadata = await sharp(source, {
      limitInputPixels: 25_000_000,
      animated: false,
    }).metadata();
    if (
      !["jpeg", "png", "webp", "avif", "heif"].includes(metadata.format ?? "")
    )
      throw new Error("Unsupported image.");
    image = await sharp(source, {
      limitInputPixels: 25_000_000,
      animated: false,
    })
      .rotate()
      .resize(512, 512, { fit: "cover", position: "centre" })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 85 })
      .toBuffer();
  } catch {
    throw new Error(
      "This photo could not be opened. Choose a JPEG, PNG or WebP image.",
    );
  }
  const version = randomUUID();
  db()
    .prepare(
      "INSERT INTO avatars (user_id,image,version) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET image=excluded.image,version=excluded.version",
    )
    .run(userId, image, version);
  return version;
}

export function removeAvatar(userId: string) {
  db().prepare("DELETE FROM avatars WHERE user_id=?").run(userId);
}
