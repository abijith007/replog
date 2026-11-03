import { checkOrigin, currentUser, jsonBody, rateLimit } from "@/lib/auth";
import { readAvatar, removeAvatar, saveAvatar } from "@/lib/avatars";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};

export async function GET(req: Request) {
  const user = await currentUser();
  if (!user)
    return Response.json(
      { error: "Please sign in." },
      { status: 401, headers },
    );
  if (new URL(req.url).searchParams.get("ownerId") !== user.id)
    return Response.json(
      { error: "Photo not found." },
      { status: 404, headers },
    );
  const avatar = readAvatar(user.id);
  if (!avatar)
    return Response.json(
      { error: "Photo not found." },
      { status: 404, headers },
    );
  return new Response(new Uint8Array(avatar.image), {
    headers: {
      ...headers,
      "Content-Type": "image/jpeg",
      "Content-Disposition": 'inline; filename="replog-avatar.jpg"',
    },
  });
}

async function update(req: Request, remove: boolean) {
  try {
    checkOrigin(req);
    const user = await currentUser();
    if (!user)
      return Response.json(
        { error: "Please sign in." },
        { status: 401, headers },
      );
    const body = await jsonBody(req);
    if (body.ownerId !== user.id)
      return Response.json(
        {
          error:
            "Your signed-in account changed. Reload before updating your photo.",
        },
        { status: 401, headers },
      );
    rateLimit(`avatar:${user.id}`);
    let avatarVersion: string | null = null;
    if (remove) removeAvatar(user.id);
    else avatarVersion = await saveAvatar(user.id, body.image);
    return Response.json({ user: { ...user, avatarVersion } }, { headers });
  } catch (e) {
    return Response.json(
      { error: e instanceof Error ? e.message : "Unable to save your photo." },
      { status: 400, headers },
    );
  }
}
export async function POST(req: Request) {
  return update(req, false);
}
export async function DELETE(req: Request) {
  return update(req, true);
}
