import { currentUser, checkOrigin, jsonBody } from "@/lib/auth";
import { addPhoto, listPhotos } from "@/lib/photos";
export const runtime = "nodejs";
export async function GET() {
  const user = await currentUser();
  if (!user)
    return Response.json({ error: "Please sign in." }, { status: 401 });
  return Response.json(
    { photos: listPhotos(user.id) },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
export async function POST(req: Request) {
  try {
    checkOrigin(req);
    const user = await currentUser();
    if (!user)
      return Response.json({ error: "Please sign in." }, { status: 401 });
    const body = await jsonBody(req);
    if (body.ownerId !== user.id)
      return Response.json(
        { error: "Sign in again before saving this photo." },
        { status: 401 },
      );
    const id = await addPhoto(user.id, body);
    return Response.json(
      { id },
      { status: 201, headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (e) {
    return Response.json(
      { error: e instanceof Error ? e.message : "Unable to save this photo." },
      { status: 400 },
    );
  }
}
