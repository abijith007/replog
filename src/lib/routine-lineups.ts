import { EXERCISES } from "./exercises";
import type { AppState, Exercise, RoutineExercise } from "./model";

const extras: Exercise[] = [
  {
    id: "replog-cable-lateral",
    name: "Cable Lateral Raise",
    muscle: "Shoulders",
    equipment: "Cable",
    instructions:
      "Raise the handle out to the side with a soft elbow bend. Lower with control.",
    custom: true,
  },
  {
    id: "replog-chest-supported-row",
    name: "Chest-supported Row",
    muscle: "Back",
    equipment: "Dumbbell",
    instructions:
      "Keep your chest supported on an incline bench. Row the dumbbells toward your ribs and lower with control.",
    custom: true,
  },
  {
    id: "replog-reverse-pec-deck",
    name: "Reverse Pec Deck",
    muscle: "Shoulders",
    equipment: "Machine",
    instructions:
      "Sit facing the pad. Open your arms with a soft elbow bend, then return under control.",
    custom: true,
  },
  {
    id: "replog-cable-curl",
    name: "Cable Curl",
    muscle: "Biceps",
    equipment: "Cable",
    instructions:
      "Keep upper arms still and curl the handle toward your shoulders. Lower with control.",
    custom: true,
  },
  {
    id: "replog-hanging-knee",
    name: "Hanging Knee Raise",
    muscle: "Core",
    equipment: "Bodyweight",
    instructions:
      "From a controlled hang, raise bent knees without swinging. Lower slowly.",
    custom: true,
  },
  {
    id: "replog-side-plank",
    name: "Side Plank",
    muscle: "Core",
    equipment: "Bodyweight",
    instructions:
      "Support yourself on one forearm with your elbow below your shoulder. Keep your body in a straight line. Hold 20–40 seconds per side; two holds on each side.",
    custom: true,
    timed: true,
  },
];
const target = (
  exerciseId: string,
  sets: number,
  repMin: number,
  repMax: number,
  notes = "",
): RoutineExercise => ({ exerciseId, sets, repMin, repMax, rest: 0, notes });
/** Import the supplied five lineups; routine identity, dates, and saved workout history stay intact. */
export function fillScreenshotRoutines(source: AppState) {
  const state = structuredClone(source);
  const all = [...EXERCISES, ...state.customExercises];
  const ids = new Map(
    extras.map((e) => {
      const existing = all.find(
        (x) => x.name.toLowerCase() === e.name.toLowerCase(),
      );
      if (existing) return [e.id, existing.id];
      if (all.some((x) => x.id === e.id))
        throw new Error(`Exercise ID collision: ${e.id}`);
      state.customExercises.push(e);
      all.push(e);
      return [e.id, e.id];
    }),
  );
  const vSquat = all.find((e) => /^v[- ]?squat$/i.test(e.name));
  const lineups: Record<string, RoutineExercise[]> = {
    push: [
      target("bench", 3, 4, 6),
      target("incline-db", 2, 8, 12),
      target("db-shoulder", 2, 8, 12, "Perform seated."),
      target("replog-cable-lateral", 3, 12, 20),
      target("overhead-tri", 2, 10, 15),
      target("crunch", 2, 10, 15),
    ],
    pull: [
      target("lat-pull", 3, 6, 10, "Alternative: Pull Up, 3 × 6–10."),
      target("replog-chest-supported-row", 3, 6, 10),
      target("replog-reverse-pec-deck", 2, 12, 20),
      target("hammer", 3, 8, 12),
      target("db-reverse-wrist-curl", 2, 15, 20, "Seated, palms down."),
    ],
    legs: [
      target(
        vSquat?.id ?? "squat",
        3,
        6,
        8,
        vSquat
          ? "Alternative: Back Squat, 3 × 6–8."
          : "Alternative: V-Squat, 3 × 6–8.",
      ),
      target("leg-curl", 3, 10, 15),
      target("leg-ext", 2, 10, 15),
      target("calf", 3, 10, 20),
      target("replog-hanging-knee", 2, 10, 15),
    ],
    upper: [
      target("bench", 3, 6, 8),
      target("replog-chest-supported-row", 3, 8, 12),
      target("lat-pull", 2, 8, 12),
      target("chest-fly", 2, 10, 15),
      target("replog-cable-lateral", 2, 12, 20),
      {
        ...target(
          "replog-cable-curl",
          2,
          10,
          15,
          "Alternate with Triceps Pushdown.",
        ),
        supersetId: "upper-cable-arms",
      },
      {
        ...target("pushdown", 2, 10, 15, "Alternate with Cable Curl."),
        supersetId: "upper-cable-arms",
      },
    ],
    lower: [
      target("rdl", 2, 6, 10),
      target("leg-press", 3, 8, 12),
      target("leg-curl", 3, 10, 15),
      target("leg-ext", 2, 10, 15),
      target("seated-calf", 3, 12, 20),
      target("db-wrist-curl", 2, 12, 20, "Seated, palms up."),
      {
        ...target(
          "replog-side-plank",
          4,
          1,
          1,
          "2 holds per side (4 total). Hold 20–40 seconds each, alternating left and right.",
        ),
        duration: 30,
      },
    ],
  };
  for (const [name, lineup] of Object.entries(lineups)) {
    const matches = state.routines.filter(
      (r) => r.name.trim().toLowerCase() === name,
    );
    if (matches.length !== 1)
      throw new Error(`Expected one ${name} routine; found ${matches.length}.`);
    matches[0].exercises = lineup.map((e) => ({
      ...e,
      exerciseId: ids.get(e.exerciseId) ?? e.exerciseId,
    }));
  }
  const known = new Set(
    [...EXERCISES, ...state.customExercises].map((e) => e.id),
  );
  for (const r of state.routines)
    for (const e of r.exercises)
      if (!known.has(e.exerciseId))
        throw new Error(`Missing exercise: ${e.exerciseId}`);
  return state;
}
