"use client";
import { useEffect, useState } from "react";
import type { User } from "./auth-screen";

export default function Avatar({
  user,
  className = "",
  preview,
}: {
  user: User;
  className?: string;
  preview?: string;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [user.id, user.avatarVersion, preview]);
  const source =
    preview ||
    (user.avatarVersion
      ? `/api/avatar?ownerId=${encodeURIComponent(user.id)}&v=${encodeURIComponent(user.avatarVersion)}`
      : "");
  return (
    <span className={`avatar profile-avatar ${className}`} aria-hidden="true">
      {source && !failed ? (
        <img
          src={source}
          alt=""
          width="64"
          height="64"
          onError={() => setFailed(true)}
        />
      ) : (
        user.name.slice(0, 1).toUpperCase()
      )}
    </span>
  );
}

export async function prepareAvatar(file: File) {
  if (file.size > 20 * 1024 * 1024)
    throw new Error("Choose a photo smaller than 20 MB.");
  const image = new Image(),
    url = URL.createObjectURL(file);
  try {
    image.src = url;
    await image.decode();
    if (
      !image.naturalWidth ||
      !image.naturalHeight ||
      image.naturalWidth * image.naturalHeight > 50_000_000
    )
      throw new Error("Choose a smaller photo.");
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 512;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Photo processing is unavailable.");
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, 512, 512);
    context.drawImage(
      image,
      (image.naturalWidth - side) / 2,
      (image.naturalHeight - side) / 2,
      side,
      side,
      0,
      0,
      512,
      512,
    );
    return canvas.toDataURL("image/jpeg", 0.85);
  } catch (e) {
    throw new Error(
      e instanceof Error && e.message.includes("smaller")
        ? e.message
        : "This photo could not be opened. Choose a JPEG, PNG or WebP image.",
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}
