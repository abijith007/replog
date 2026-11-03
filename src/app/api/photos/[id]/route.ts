import { currentUser, checkOrigin } from "@/lib/auth";
import { readPhoto, deletePhoto } from "@/lib/photos";
export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
export async function GET(_req: Request, context: Context) {
  const user = await currentUser();
  if (!user)
    return Response.json({ error: "Please sign in." }, { status: 401 });
  const { id } = await context.params,
    photo = readPhoto(user.id, id);
  if (!photo)
    return Response.json({ error: "Photo not found." }, { status: 404 });
  return new Response(new Uint8Array(photo.image), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": 'inline; filename="replog-progress.jpg"',
    },
  });
}
export async function DELETE(req: Request, context: Context) {
  try {
    checkOrigin(req);
    const user = await currentUser();
    if (!user)
      return Response.json({ error: "Please sign in." }, { status: 401 });
    const { id } = await context.params;
    if (!deletePhoto(user.id, id))
      return Response.json({ error: "Photo not found." }, { status: 404 });
    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}
