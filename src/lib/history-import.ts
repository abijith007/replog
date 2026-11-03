import {
  type AppState,
  type Exercise,
  type Workout,
  type SetEntry,
  type WorkoutExercise,
  type WeightUnit,
  stateSchema,
  uid,
} from "./model";
import { EXERCISES } from "./exercises";
import { toKg, toKmDistance } from "./units";
import { validateReferences } from "./training";
export const HISTORY_TEMPLATE =
  "workout_name,start_time,end_time,exercise,weight,weight_unit,reps,duration_seconds,distance,distance_unit,set_type,notes,workout_notes\nPush,2026-01-05 18:00:00,2026-01-05 19:00:00,Bench Press,60,kg,8,,,,normal,,\n";
export type ImportOptions = {
  weightUnit: WeightUnit;
  distanceUnit: "km" | "mi";
  dateOrder: "MDY" | "DMY";
};
export type ImportMapping = {
  key: string;
  name: string;
  tracking: "strength" | "cardio";
  exerciseId: string;
  muscle: Exercise["muscle"] | "";
  equipment: Exercise["equipment"];
};
type ImportedRow = {
  line: number;
  title: string;
  start: string;
  end: string;
  duration: number;
  durationRecorded: boolean;
  key: string;
  movement: string;
  tracking: "strength" | "cardio";
  weight: number;
  reps: number;
  time: number;
  distance: number;
  kind: SetEntry["kind"];
  notes: string;
  workoutNotes: string;
  superset?: string;
  order?: string;
};
export type ParsedHistory = {
  format: "Hevy" | "Strong" | "CSV";
  rows: ImportedRow[];
  errors: string[];
  warnings: string[];
  mappings: ImportMapping[];
  rowCount: number;
};
const normalize = (v: string) =>
  v
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
function csv(text: string) {
  const first = text.replace(/^\uFEFF/, "").split(/\r?\n/)[0];
  const scores = [",", ";", "\t"]
      .map((d) => ({ d, n: [...first].filter((c) => c === d).length }))
      .sort((a, b) => b.n - a.n),
    delimiter = scores[0].d;
  const rows: string[][] = [];
  let row: string[] = [],
    cell = "",
    quoted = false,
    closed = false;
  text = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          quoted = false;
          closed = true;
        }
      } else cell += c;
    } else if (c === '"') {
      if (cell.trim() || closed)
        throw new Error(
          "Malformed CSV quote. Enclose the entire cell in double quotes.",
        );
      quoted = true;
      cell = "";
    } else if (c === delimiter || c === "\n" || c === "\r") {
      row.push(cell.trim());
      cell = "";
      closed = false;
      if (c !== delimiter) {
        if (c === "\r" && text[i + 1] === "\n") i++;
        if (row.some((x) => x !== "")) rows.push(row);
        row = [];
      }
    } else {
      if (closed && c.trim())
        throw new Error("Unexpected text after a quoted CSV cell.");
      cell += c;
    }
    if (rows.length > 50001)
      throw new Error("Use a CSV with at most 50,000 set rows.");
  }
  if (quoted)
    throw new Error("A quoted CSV cell is missing its closing quote.");
  row.push(cell.trim());
  if (row.some((x) => x !== "")) rows.push(row);
  if (rows.length > 50001)
    throw new Error("Use a CSV with at most 50,000 set rows.");
  if (rows.length < 2)
    throw new Error("Add a header and at least one set row.");
  return rows;
}
export function importDate(value: string, order: ImportOptions["dateOrder"]) {
  const iso = value.trim();
  let match: RegExpMatchArray | null,
    y: number,
    m: number,
    d: number,
    h = 0,
    min = 0,
    sec = 0;
  if (
    (match = iso.match(
      /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?)?(Z|[+-]\d{2}:?\d{2})?$/i,
    ))
  ) {
    y = +match[1];
    m = +match[2];
    d = +match[3];
    h = +(match[4] ?? 0);
    min = +(match[5] ?? 0);
    sec = +(match[6] ?? 0);
  } else if (
    (match = iso.match(
      /^(\d{1,2}) ([A-Za-z]{3}) (\d{4}),?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?$/,
    ))
  ) {
    y = +match[3];
    m =
      [
        "jan",
        "feb",
        "mar",
        "apr",
        "may",
        "jun",
        "jul",
        "aug",
        "sep",
        "oct",
        "nov",
        "dec",
      ].indexOf(match[2].toLowerCase()) + 1;
    d = +match[1];
    h = +match[4];
    min = +match[5];
    sec = +(match[6] ?? 0);
  } else if (
    (match = iso.match(
      /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ ,]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?)?$/i,
    ))
  ) {
    y = +match[3];
    m = +(order === "MDY" ? match[1] : match[2]);
    d = +(order === "MDY" ? match[2] : match[1]);
    h = +(match[4] ?? 0);
    min = +(match[5] ?? 0);
    sec = +(match[6] ?? 0);
    if (match[7]) {
      if (h < 1 || h > 12) throw new Error("Invalid 12-hour time.");
      h = (h % 12) + (match[7].toUpperCase() === "PM" ? 12 : 0);
    }
  } else
    throw new Error(
      "Use an ISO date/time, “5 Jan 2026, 18:00”, or a slash date with the selected date order.",
    );
  if (
    y < 2000 ||
    y > 2100 ||
    m < 1 ||
    m > 12 ||
    d < 1 ||
    d > new Date(y, m, 0).getDate() ||
    h > 23 ||
    min > 59 ||
    sec > 59
  )
    throw new Error("Invalid workout date or time.");
  const hasZone = /([zZ]|[+-]\d{2}:?\d{2})$/.test(iso),
    date = hasZone
      ? new Date(iso.replace(" ", "T"))
      : new Date(y, m - 1, d, h, min, sec);
  if (!Number.isFinite(date.getTime()))
    throw new Error("Invalid workout date or time.");
  return date.toISOString();
}
function numeric(value: string, label: string, max: number, integer = false) {
  if (value === "") return 0;
  // Semicolon exports may use decimal commas. Thousands separators are intentionally unsupported.
  const raw = value.replace(",", ".");
  if (!/^\d+(?:\.\d+)?$/.test(raw))
    throw new Error(`${label} must be a non-negative number.`);
  const n = Number(raw);
  if (!Number.isFinite(n) || n > max || (integer && !Number.isInteger(n)))
    throw new Error(`${label} is outside the supported range.`);
  return n;
}
function duration(value: string) {
  if (!value) return 0;
  if (/^\d+(?:\.\d+)?$/.test(value))
    return numeric(value, "Workout duration (seconds)", 604800);
  if (/^\d{1,3}:\d{2}(?::\d{2})?$/.test(value)) {
    const p = value.split(":").map(Number);
    if (p.slice(1).some((n) => n > 59)) throw new Error("Invalid duration.");
    return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + p[1];
  }
  const match = value.match(
    /^(?:(\d+)\s*h)?\s*(?:(\d+)\s*m)?\s*(?:(\d+)\s*s)?$/i,
  );
  if (!match || !match.slice(1).some(Boolean))
    throw new Error("Use a duration in seconds, hh:mm:ss or “1h 15m”.");
  return +(match[1] ?? 0) * 3600 + +(match[2] ?? 0) * 60 + +(match[3] ?? 0);
}
function weightUnit(value: string, fallback: WeightUnit): WeightUnit {
  if (!value) return fallback;
  if (/^(kg|kgs|kilograms?)$/i.test(value)) return "kg";
  if (/^(lb|lbs|pounds?)$/i.test(value)) return "lb";
  throw new Error("Unknown weight unit. Use kg or lbs.");
}
function distanceUnit(value: string, fallback: "km" | "mi") {
  if (!value) return fallback;
  if (/^(km|kilometers?)$/i.test(value)) return "km" as const;
  if (/^(mi|miles?)$/i.test(value)) return "mi" as const;
  if (/^(m|meters?)$/i.test(value)) return "m" as const;
  throw new Error("Unknown distance unit. Use km, mi or m.");
}
export function parseHistory(
  text: string,
  state: AppState,
  options: ImportOptions,
  now = new Date(),
): ParsedHistory {
  if (new TextEncoder().encode(text).byteLength > 5 * 1024 * 1024)
    throw new Error("Use a CSV file smaller than 5 MB.");
  const records = csv(text),
    header = records[0].map(normalize);
  if (new Set(header.filter(Boolean)).size !== header.filter(Boolean).length)
    throw new Error("Column names must be unique.");
  const hevy = header.includes("exercisetitle") && header.includes("starttime"),
    strong = header.includes("exercisename") && header.includes("workoutname");
  const get = (row: string[], ...names: string[]) => {
    for (const n of names) {
      const index = header.indexOf(normalize(n));
      if (index >= 0 && row[index]?.trim()) return row[index].trim();
    }
    return "";
  };
  if (
    !header.some((h) =>
      ["exercise", "exercisename", "exercisetitle"].includes(h),
    ) ||
    !header.some((h) => ["date", "starttime", "startedat"].includes(h))
  )
    throw new Error(
      "Missing exercise and start_time/Date columns. Download the example CSV for the supported layout.",
    );
  const errors: string[] = [],
    warnings = new Set<string>(),
    rows: ImportedRow[] = [];
  if (
    !header.some((h) =>
      ["weightkg", "weightlbs", "weightlb", "weightunit"].includes(h),
    )
  )
    warnings.add(
      `Weight units are not explicit. Using ${options.weightUnit === "lb" ? "lbs" : "kg"} for unlabelled weights; confirm this matches the export.`,
    );
  warnings.add(
    "Timestamps without a timezone use this device’s local timezone. Check the dates in the preview.",
  );
  for (let i = 1; i < records.length; i++) {
    const row = records[i],
      line = i + 1;
    try {
      if (row.length !== header.length)
        throw new Error(
          `Expected ${header.length} columns; found ${row.length}.`,
        );
      const start = importDate(
          get(row, "start_time", "started_at", "date"),
          options.dateOrder,
        ),
        title =
          get(row, "title", "workout_name", "workout") || "Imported workout",
        movement = get(row, "exercise_title", "exercise_name", "exercise");
      if (new Date(start) > now)
        throw new Error("Workout date is in the future.");
      if (!movement || movement.length > 100 || title.length > 100)
        throw new Error("Workout and exercise names must be 1–100 characters.");
      const kg = get(row, "weight_kg"),
        lb = get(row, "weight_lbs", "weight_lb");
      if (kg && lb) throw new Error("A set cannot specify both kg and lbs.");
      const weight = toKg(
        numeric(kg || lb || get(row, "weight"), "Weight", 5000),
        kg
          ? "kg"
          : lb
            ? "lb"
            : weightUnit(get(row, "weight_unit"), options.weightUnit),
      );
      if (weight > 2000) throw new Error("Weight exceeds 2,000 kg.");
      const reps = numeric(get(row, "reps"), "Reps", 999, true),
        time = numeric(
          get(row, "duration_seconds", "seconds"),
          "Set duration",
          86400,
        ),
        km = get(row, "distance_km"),
        mi = get(row, "distance_miles"),
        meters = get(row, "distance_meters");
      if ([km, mi, meters].filter(Boolean).length > 1)
        throw new Error("A set cannot specify multiple distance units.");
      const rawDistance = numeric(
          km || mi || meters || get(row, "distance"),
          "Distance",
          1000000,
        ),
        du = km
          ? "km"
          : mi
            ? "mi"
            : meters
              ? "m"
              : distanceUnit(get(row, "distance_unit"), options.distanceUnit),
        distance =
          du === "m" ? rawDistance / 1000 : toKmDistance(rawDistance, du);
      if (distance > 1000) throw new Error("Distance exceeds 1,000 km.");
      const tracking = reps > 0 ? "strength" : "cardio";
      if (tracking === "strength" && (time > 0 || distance > 0))
        throw new Error(
          "This row combines reps with time/distance. Separate the lifting and timed entries before importing.",
        );
      if (tracking === "cardio" && (time <= 0 || weight > 0))
        throw new Error(
          "A timed entry needs positive seconds and no lifting load.",
        );

      const type = get(row, "set_type").toLowerCase(),
        order = get(row, "set_index", "set_order", "set_number");
      const kind: SetEntry["kind"] =
        type === "warmup" || type === "warm-up" || order === "W"
          ? "warmup"
          : type === "dropset" || type === "drop"
            ? "drop"
            : type === "failure"
              ? "failure"
              : "normal";
      if (
        type &&
        !["normal", "warmup", "warm-up", "dropset", "drop", "failure"].includes(
          type,
        )
      )
        throw new Error(`Unsupported set type “${type}”.`);
      const totalRaw = get(row, "workout_duration", "duration"),
        total = duration(totalRaw),
        endValue = get(row, "end_time", "completed_at"),
        end = endValue
          ? importDate(endValue, options.dateOrder)
          : new Date(new Date(start).getTime() + total * 1000).toISOString();
      const elapsed =
        (new Date(end).getTime() - new Date(start).getTime()) / 1000;
      if (elapsed < 0 || elapsed > 604800 || new Date(end) > now)
        throw new Error(
          "Finish time must be after start, in the past, and within seven days.",
        );
      const notes = get(row, "exercise_notes", "notes"),
        workoutNotes = get(row, "description", "workout_notes");
      if (notes.length > 3000 || workoutNotes.length > 3000)
        throw new Error("Notes must be at most 3,000 characters.");
      rows.push({
        line,
        title,
        start,
        end,
        duration: elapsed,
        durationRecorded: !!(endValue || totalRaw),
        key: JSON.stringify([start, title]),
        movement,
        tracking,
        weight,
        reps,
        time,
        distance,
        kind,
        notes,
        workoutNotes,
        ...(get(row, "superset_id")
          ? { superset: get(row, "superset_id") }
          : {}),
        ...(order ? { order } : {}),
      });
    } catch (e) {
      errors.push(`Row ${line}: ${(e as Error).message}`);
    }
  }
  const library = [...EXERCISES, ...state.customExercises],
    unique = new Map<string, ImportedRow>();
  for (const row of rows)
    unique.set(JSON.stringify([row.movement, row.tracking]), row);
  const mappings = [...unique].map(([key, r]): ImportMapping => {
    const equipmentMatch = r.movement.match(
        /\((barbell|dumbbell|cable|machine|bodyweight|kettlebell)\)/i,
      ),
      equipment = (
        equipmentMatch
          ? equipmentMatch[1][0].toUpperCase() +
            equipmentMatch[1].slice(1).toLowerCase()
          : r.tracking === "cardio"
            ? "None"
            : "Machine"
      ) as Exercise["equipment"];
    const base = normalize(r.movement.replace(/\([^)]*\)/g, ""));
    const matches = library.filter(
      (e) =>
        (e.tracking ?? "strength") === r.tracking &&
        (normalize(e.name) === normalize(r.movement) ||
          (normalize(e.name) === base &&
            (!equipmentMatch || e.equipment === equipment))),
    );
    return {
      key,
      name: r.movement,
      tracking: r.tracking,
      exerciseId: matches.length === 1 ? matches[0].id : "",
      muscle: r.tracking === "cardio" ? "Cardio" : "",
      equipment,
    };
  });
  return {
    format: hevy ? "Hevy" : strong ? "Strong" : "CSV",
    rows,
    errors,
    warnings: [...warnings],
    mappings,
    rowCount: records.length - 1,
  };
}
const round = (n: number) => Math.round(n * 10000) / 10000;
/** Deliberately ignores notes and IDs, and compares actual sets rather than names alone. */
export function workoutFingerprint(w: Workout) {
  return JSON.stringify([
    w.startedAt,
    w.exercises
      .map((e) => [
        e.exerciseId,
        e.tracking ?? "strength",
        e.sets
          .filter((s) => s.done)
          .map((s) => [
            round(s.weight),
            s.reps,
            round(s.duration ?? 0),
            round(s.distance ?? 0),
            s.kind,
          ])
          .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
      ])
      .sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
  ]);
}
export function previewHistory(
  state: AppState,
  parsed: ParsedHistory,
  mappings: ImportMapping[],
) {
  const errors = [...parsed.errors],
    library = [...EXERCISES, ...state.customExercises],
    custom: Exercise[] = [],
    resolved = new Map<string, Exercise>(),
    newNames = new Set(library.map((e) => normalize(e.name)));
  for (const mapping of mappings) {
    let exercise = library.find((e) => e.id === mapping.exerciseId);
    if (mapping.exerciseId && !exercise) {
      errors.push(`Choose a valid exercise for ${mapping.name}.`);
      continue;
    }
    if (exercise && (exercise.tracking ?? "strength") !== mapping.tracking) {
      errors.push(
        `${mapping.name}: choose a movement with ${mapping.tracking === "cardio" ? "time" : "weight and reps"} tracking.`,
      );
      continue;
    }
    if (!exercise) {
      if (!mapping.muscle) {
        errors.push(
          `Choose a muscle group for new exercise “${mapping.name}”.`,
        );
        continue;
      }
      const name = mapping.name.trim();
      if (newNames.has(normalize(name))) {
        errors.push(
          `“${name}” already exists. Map it to the existing exercise or rename it.`,
        );
        continue;
      }
      exercise = {
        id: uid(),
        name,
        muscle: mapping.muscle,
        equipment: mapping.equipment,
        instructions: "",
        custom: true,
        ...(mapping.tracking === "cardio" ? { tracking: "cardio" } : {}),
      };
      custom.push(exercise);
      newNames.add(normalize(name));
    }
    resolved.set(mapping.key, exercise);
  }
  const groups = new Map<string, ImportedRow[]>();
  for (const row of parsed.rows)
    groups.set(row.key, [...(groups.get(row.key) ?? []), row]);
  const seen = new Set(
      state.workouts.filter((w) => !w.sample).map(workoutFingerprint),
    ),
    workouts: Workout[] = [],
    duplicates: Workout[] = [],
    warnings: string[] = [];
  for (const group of groups.values()) {
    const first = group[0],
      movementRows = new Map<string, ImportedRow[]>(),
      supersetIds = new Map<string, string>();
    let invalid = false;
    if (
      group.some(
        (r) => r.end !== first.end || r.workoutNotes !== first.workoutNotes,
      )
    ) {
      errors.push(
        `${first.title}: workout finish time or notes differ between rows.`,
      );
      continue;
    }
    for (const row of group) {
      const match = resolved.get(JSON.stringify([row.movement, row.tracking]));
      if (!match) {
        invalid = true;
        continue;
      }
      movementRows.set(match.id, [...(movementRows.get(match.id) ?? []), row]);
    }
    if (invalid) continue;
    const exercises: WorkoutExercise[] = [];
    for (const [exerciseId, rows] of movementRows) {
      const rawNames = new Set(rows.map((r) => r.movement));
      if (rawNames.size > 1) {
        errors.push(
          `${first.title}: multiple exercise names map to the same movement. Keep distinct exercises mapped separately.`,
        );
        invalid = true;
        continue;
      }
      const orders = rows
        .filter((r) => r.order && /^\d+$/.test(r.order))
        .map((r) => r.order);
      if (new Set(orders).size !== orders.length) {
        errors.push(
          `${first.title} · ${rows[0].movement}: duplicate set numbers. Remove repeated rows.`,
        );
        invalid = true;
        continue;
      }
      if (rows.length > 20) {
        errors.push(
          `${first.title} · ${rows[0].movement}: RepLog supports at most 20 sets per movement.`,
        );
        invalid = true;
        continue;
      }
      if (
        rows.some(
          (r) => r.superset !== rows[0].superset || r.notes !== rows[0].notes,
        )
      ) {
        errors.push(
          `${first.title} · ${rows[0].movement}: exercise notes or superset differ between rows.`,
        );
        invalid = true;
        continue;
      }
      const superset = rows[0].superset;
      if (superset && !supersetIds.has(superset))
        supersetIds.set(superset, uid());
      if (rows[0].tracking === "cardio" && superset)
        warnings.push(
          `${first.title}: timed exercises were left out of supersets.`,
        );
      const sorted = [...rows].sort((a, b) =>
        a.order && b.order && /^\d+$/.test(a.order) && /^\d+$/.test(b.order)
          ? Number(a.order) - Number(b.order)
          : a.line - b.line,
      );
      exercises.push({
        exerciseId,
        notes: rows[0].notes,
        ...(rows[0].tracking === "cardio" ? { tracking: "cardio" } : {}),
        ...(superset && rows[0].tracking !== "cardio"
          ? { supersetId: supersetIds.get(superset) }
          : {}),
        sets: sorted.map((r) => ({
          id: uid(),
          weight: r.weight,
          reps: r.reps,
          rpe: null,
          kind: r.kind,
          done: true,
          ...(r.tracking === "cardio"
            ? { duration: r.time, distance: r.distance }
            : {}),
        })),
      });
    }
    if (exercises.length > 40) {
      errors.push(
        `${first.title}: RepLog supports at most 40 exercises per workout.`,
      );
      invalid = true;
    }
    if (invalid) continue;
    const workout: Workout = {
      id: uid(),
      name: first.title,
      routineId: null,
      startedAt: first.start,
      completedAt: first.end,
      duration: first.duration,
      durationRecorded: first.durationRecorded,
      entryMode: "manual",
      notes: first.workoutNotes,
      exercises,
    };
    const signature = workoutFingerprint(workout);
    if (seen.has(signature)) duplicates.push(workout);
    else {
      seen.add(signature);
      workouts.push(workout);
    }
  }
  const neededIds = new Set(
      workouts.flatMap((w) => w.exercises.map((e) => e.exerciseId)),
    ),
    neededCustom = custom.filter((e) => neededIds.has(e.id));
  if (state.customExercises.length + neededCustom.length > 300)
    errors.push(
      "Your custom exercise library would exceed 300 movements. Map more names to existing exercises.",
    );
  if (state.workouts.length + workouts.length > 5000)
    errors.push(
      "Your history would exceed 5,000 workouts. Import a smaller file.",
    );
  return {
    workouts,
    duplicates,
    customExercises: neededCustom,
    errors: [...new Set(errors)],
    warnings: [...new Set(warnings)],
  };
}
export function applyHistoryImport(
  state: AppState,
  parsed: ParsedHistory,
  mappings: ImportMapping[],
): AppState {
  const preview = previewHistory(state, parsed, mappings);
  if (preview.errors.length) throw new Error(preview.errors[0]);
  if (!preview.workouts.length)
    throw new Error(
      "No new workouts to import. Matching sessions are already in your history.",
    );
  const next = stateSchema.parse({
    ...state,
    workouts: [...state.workouts, ...preview.workouts],
    customExercises: [...state.customExercises, ...preview.customExercises],
  });
  if (
    !validateReferences(
      next,
      EXERCISES.map((e) => e.id),
    )
  )
    throw new Error("An imported exercise reference is invalid.");
  if (
    new TextEncoder().encode(JSON.stringify(next)).byteLength >
    4.8 * 1024 * 1024
  )
    throw new Error(
      "This import would exceed the account data limit. Use a smaller file.",
    );
  return next;
}
