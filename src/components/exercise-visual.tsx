import type { Exercise } from "@/lib/model";

export function exerciseVisualKind(
  exercise: Pick<Exercise, "name" | "equipment" | "muscle" | "tracking">,
) {
  const name = exercise.name.toLowerCase();
  if (/bike|cycl/.test(name)) return "cycle";
  if (/rowing machine/.test(name)) return "rowing";
  if (/run|walk|treadmill|stair|elliptical|jump rope/.test(name)) return "run";
  if (/side plank/.test(name)) return "side-plank";
  if (/plank|ab wheel/.test(name)) return "plank";
  if (/wrist|forearm/.test(name)) return "wrist";
  if (/calf/.test(name)) return "calf";
  if (/leg curl/.test(name)) return "leg-curl";
  if (/leg extension/.test(name)) return "leg-extension";
  if (/leg press/.test(name)) return "leg-press";
  if (/squat|lunge|split/.test(name)) return "squat";
  if (/deadlift|hinge|good morning/.test(name)) return "hinge";
  if (/leg raise|knee raise/.test(name)) return "leg-raise";
  if (/crunch/.test(name)) return "crunch";
  if (/pull.?up|chin.?up/.test(name)) return "pull-up";
  if (/pulldown/.test(name)) return "pulldown";
  if (/seated.*cable.*row/.test(name)) return "seated-row";
  if (/chest.supported.*row/.test(name)) return "supported-row";
  if (/row/.test(name)) return "row";
  if (/reverse.*(pec|fly)|rear.*(delt|fly)|face pull/.test(name))
    return "rear-fly";
  if (/iso.lateral.*(bench|press)/.test(name)) return "machine-press";
  if (/shrug/.test(name)) return "shrug";
  if (/lateral/.test(name)) return "lateral";
  if (/fly|flies|pec deck/.test(name)) return "fly";
  if (/push.?up/.test(name)) return "push-up";
  if (/incline/.test(name)) return "incline";
  if (/chest press/.test(name) && exercise.equipment === "Machine")
    return "machine-press";
  if (/bench/.test(name)) return "bench";
  if (/shoulder press|overhead press/.test(name)) return "overhead";
  if (/overhead.*(tricep|extension)|skull/.test(name))
    return "triceps-overhead";
  if (/pushdown|tricep|dip/.test(name)) return "triceps";
  if (/curl/.test(name)) return "curl";
  if (/hip|glute|kickback/.test(name)) return "bridge";
  return exercise.equipment === "Bodyweight"
    ? "bodyweight"
    : exercise.equipment.toLowerCase();
}

// Small movement pictograms keep the catalog recognizable without external image assets.
const art: Record<
  string,
  { head: [number, number]; body: string; gear?: string }
> = {
  shrug: {
    head: [32, 14],
    body: "M32 20V39L24 55M32 39L40 55M32 24L22 21L18 38M32 24L42 21L46 38",
    gear: "M13 36V44M21 36V44M12 40H22M43 36V44M51 36V44M42 40H52M19 17L22 12L25 17M39 17L42 12L45 17",
  },
  "machine-press": {
    head: [23, 17],
    body: "M23 23V40L38 42V55M23 29L36 27L42 23",
    gear: "M14 20V45H34M19 45V56M52 10V55M42 18V29M42 23H52",
  },
  "seated-row": {
    head: [21, 21],
    body: "M21 27L25 41H40L53 50M23 31L37 35L46 31",
    gear: "M14 45H34M19 45V55M57 12V55M46 31H57",
  },
  "supported-row": {
    head: [34, 18],
    body: "M30 24L23 36L17 53M23 36L35 53M29 27L40 37L46 32",
    gear: "M14 27L32 42M24 36L18 54M43 28L49 36",
  },
  bench: {
    head: [17, 30],
    body: "M22 34H39L45 49H55M30 34V16M30 16H40",
    gear: "M10 39H42M15 39V53M39 39V53M22 13H47M24 9V18M44 9V18",
  },
  incline: {
    head: [20, 23],
    body: "M24 28L37 39L42 52H54M28 30L36 13M36 13H45",
    gear: "M12 27L37 45M18 33L14 53M37 45V53M33 9V17M46 9V17",
  },
  overhead: {
    head: [32, 25],
    body: "M32 30V44L23 56M32 44L41 56M32 33L21 27V12M32 33L43 27V12",
    gear: "M17 10H47M20 6V15M44 6V15",
  },
  fly: {
    head: [32, 18],
    body: "M32 23V40L23 54M32 40L41 54M32 28L16 22L11 30M32 28L48 22L53 30",
    gear: "M7 9V49M57 9V49M7 12L11 30M57 12L53 30",
  },
  "rear-fly": {
    head: [33, 22],
    body: "M31 28L27 39L22 54M27 39L40 53M30 30L14 20M30 30L50 20",
    gear: "M11 15L17 24M47 15L53 24M22 42H41M38 42V55",
  },
  lateral: {
    head: [32, 16],
    body: "M32 22V39L24 55M32 39L40 55M32 27H12M32 27H52",
    gear: "M9 23V32M14 23V32M50 23V32M55 23V32",
  },
  "push-up": {
    head: [15, 29],
    body: "M21 31L44 37L56 47M23 32L19 44V50M33 34L30 44V50",
    gear: "M8 53H58",
  },
  row: {
    head: [34, 20],
    body: "M31 26L24 38L19 54M24 38L39 52M30 29L39 35L45 30",
    gear: "M44 25V36M49 25V36M42 30H51",
  },
  pulldown: {
    head: [31, 28],
    body: "M31 34V45L43 50V56M31 37L19 29V20M31 37L43 29V20",
    gear: "M9 8H55V56M31 8V16M17 18H46M23 47H40M27 47V56",
  },
  "pull-up": {
    head: [32, 26],
    body: "M32 32V45L25 56M32 45L39 56M32 35L18 25V12M32 35L46 25V12",
    gear: "M9 10H55M13 6V15M51 6V15",
  },
  curl: {
    head: [30, 17],
    body: "M30 23V40L22 55M30 40L39 55M30 28L20 38L12 30M30 28L40 38L48 30",
    gear: "M9 25L15 34M45 25L51 34",
  },
  triceps: {
    head: [29, 20],
    body: "M29 26V42L21 56M29 42L39 56M29 31L39 34V44",
    gear: "M51 8V56M39 9H53M39 9V43M34 45H45",
  },
  "triceps-overhead": {
    head: [31, 27],
    body: "M31 33V44L23 56M31 44L39 56M31 35L23 20L32 10L40 20L31 35",
    gear: "M28 7H37M28 12H37",
  },
  squat: {
    head: [32, 16],
    body: "M32 22L28 34L44 42L38 55H48M28 34L17 43L22 55H11M29 25L16 24M33 25L47 24",
    gear: "M10 22H53M13 16V28M50 16V28",
  },
  hinge: {
    head: [36, 18],
    body: "M32 23L23 34L20 53M23 34L35 53M31 25L39 43M27 28L29 43",
    gear: "M14 46H54M18 39V53M50 39V53",
  },
  "leg-press": {
    head: [15, 29],
    body: "M20 34L31 44L41 31L48 30M29 42L37 24L45 22",
    gear: "M10 34L27 51H42M28 51V57M47 15L57 30M52 22L38 49",
  },
  "leg-curl": {
    head: [24, 18],
    body: "M24 24V39L40 41L35 53L46 55M24 29L14 36",
    gear: "M17 42H43M20 42V56M39 50L45 52",
  },
  "leg-extension": {
    head: [24, 18],
    body: "M24 24V39L40 40L52 29M24 29L14 36",
    gear: "M17 42H43M20 42V56M47 26L55 31",
  },
  calf: {
    head: [29, 14],
    body: "M29 20V37L25 49L34 50M29 37L39 48L46 48M29 25L18 31M29 25L42 22",
    gear: "M18 54H51V59M15 9V40",
  },
  wrist: {
    head: [20, 17],
    body: "M21 23L27 36L38 37L45 31M27 36L18 48V56M27 36L34 51V56",
    gear: "M12 41H43M15 41V56M44 27L50 33M43 33L49 39",
  },
  crunch: {
    head: [35, 24],
    body: "M31 29L25 38L31 48H47M31 29L41 17M25 38L18 48H11",
    gear: "M49 7V55M42 8H50M41 8V17",
  },
  "leg-raise": {
    head: [30, 23],
    body: "M30 29V40L48 45M30 40L45 51M30 32L17 22V10M30 32L43 22V10",
    gear: "M10 8H53M13 8V56M50 8V56",
  },
  plank: {
    head: [16, 27],
    body: "M22 30L46 38L57 47M23 31L18 46H8M32 33L29 46H20",
    gear: "M7 52H58",
  },
  "side-plank": {
    head: [18, 29],
    body: "M23 33L47 43L57 49M25 34L20 49H12M27 34L34 13M47 43L53 49",
    gear: "M7 54H59",
  },
  bridge: {
    head: [12, 43],
    body: "M18 44L33 31L47 35L56 49M33 31L41 50M23 40L19 50",
    gear: "M7 54H59",
  },
  cycle: {
    head: [33, 13],
    body: "M31 19L23 29L38 35L31 49M29 22L43 26H51",
    gear: "M17 49L27 32L40 49H17M27 32H44L51 49M12 49A8 8 0 1 0 28 49A8 8 0 1 0 12 49M43 49A8 8 0 1 0 59 49A8 8 0 1 0 43 49",
  },
  run: {
    head: [36, 13],
    body: "M33 19L27 34L41 42L50 39M27 34L21 48L10 53M31 24L18 20L10 27M31 24L43 28L51 21",
    gear: "M8 58H57",
  },
  rowing: {
    head: [27, 20],
    body: "M27 26L33 39L46 40L54 50M30 31L16 34L11 29",
    gear: "M8 54H58M31 43H42M11 23L17 42",
  },
  bodyweight: {
    head: [32, 16],
    body: "M32 22V39L22 56M32 39L42 56M32 27L15 36M32 27L49 36",
  },
};
export default function ExerciseVisual({
  exercise,
  size = 32,
}: {
  exercise?: Exercise;
  size?: number;
}) {
  const kind = exercise ? exerciseVisualKind(exercise) : "bodyweight";
  const figure = art[kind] ?? art.bodyweight;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      data-exercise-visual={kind}
    >
      <circle cx={figure.head[0]} cy={figure.head[1]} r="4" />
      <path d={figure.body} />
      {figure.gear && <path d={figure.gear} opacity=".6" />}
      {exercise?.equipment === "Dumbbell" && (
        <path d="M49 6L58 15M48 9L52 5M55 16L59 12" strokeWidth="2" />
      )}
      {exercise?.equipment === "Machine" && (
        <path d="M4 7V18M4 7H13" opacity=".6" />
      )}
    </svg>
  );
}
