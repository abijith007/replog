import { preserveInjuryContext } from "@/lib/workout-context";
import { currentUser, checkOrigin, jsonBody } from "@/lib/auth";
import { db, loadState, saveState } from "@/lib/db";
import { stateSchema } from "@/lib/model";
import { EXERCISES } from "@/lib/exercises";
import { validateReferences } from "@/lib/training";
import { sameState } from "@/lib/sync-merge";
import { repeatedWorkoutSaves } from "@/lib/workout-duplicates";
import { preserveMachineSetups } from "@/lib/machine-setups";
export const runtime = "nodejs";
export async function GET(req: Request) {
  const user = await currentUser();
  if (!user)
    return Response.json({ error: "Please sign in." }, { status: 401 });
  const headers = { "Cache-Control": "private, no-store" };
  const tag = (version: number) => `"${user.id}:${version}"`;
  const previous = req.headers.get("if-none-match");
  if (previous) {
    const row = db().prepare("SELECT version FROM app_state WHERE user_id=?")
      .get(user.id) as { version: number } | undefined;
    if (row && previous === tag(row.version))
      return new Response(null, { status: 304, headers: { ...headers, ETag: previous } });
  }
  const data = loadState(user.id);
  return Response.json({ ...data, ownerId: user.id }, {
    headers: { ...headers, ETag: tag(data.version) },
  });
}
export async function PUT(req: Request) {
  try {
    checkOrigin(req);
    const user = await currentUser();
    if (!user)
      return Response.json({ error: "Please sign in." }, { status: 401 });
    const body = await jsonBody(req);
    if (body.ownerId !== undefined && body.ownerId !== user.id)
      return Response.json(
        { error: "Sign in again to sync the account saved on this device." },
        { status: 401 },
      );
    const parsed = stateSchema.safeParse(body.state);
    if (
      !Number.isSafeInteger(body.version) ||
      body.version < 0 ||
      !parsed.success
    )
      return Response.json(
        {
          error: parsed.success
            ? "Invalid revision."
            : parsed.error.issues[0].message,
        },
        { status: 400 },
      );
    if (
      !validateReferences(
        parsed.data,
        EXERCISES.map((e) => e.id),
      )
    )
      return Response.json(
        { error: "A routine or exercise reference is missing." },
        { status: 400 },
      );
    const current = loadState(user.id);
    const incoming = stateSchema.parse(
      preserveMachineSetups(
        preserveInjuryContext(parsed.data, current.state),
        current.state,
      ),
    );
    incoming.workouts = incoming.workouts.map((workout) => {
      const saved = current.state.workouts.find((w) => w.id === workout.id);
      return saved?.separateSession && workout.separateSession === undefined
        ? { ...workout, separateSession: true }
        : workout;
    });
    // The previous response may have been lost when the phone went offline.
    // Acknowledging the already-saved snapshot is safe and creates no new revision.
    if (body.version < current.version && sameState(incoming, current.state))
      return Response.json({ version: current.version });
    if (repeatedWorkoutSaves(incoming.workouts).length)
      return Response.json(
        {
          error:
            "Two saves appear to belong to the same workout. Review which save to keep before syncing.",
          code: "REVIEW_REPEATED_SAVE",
        },
        { status: 409 },
      );
    if (!saveState(user.id, incoming, body.version))
      return Response.json(
        {
          error:
            "Your training changed on another device. Reload to use the latest data. Your unsaved changes remain on this screen.",
        },
        { status: 409 },
      );
    return Response.json({ version: body.version + 1 });
  } catch (e) {
    return Response.json(
      { error: e instanceof Error ? e.message : "Unable to save." },
      { status: 400 },
    );
  }
}
