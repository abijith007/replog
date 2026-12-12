import { z } from "zod";
const id = z.string().min(1).max(100);
const text = z.string().max(3000);
export const weightUnitSchema = z.enum(["kg", "lb"]);
export const machineSetupSchema = z.object({
  seat: z.string().trim().max(60),
  grip: z.string().trim().max(80),
  startingWeightKg: z.number().min(0).max(500).nullable(),
});
export type MachineSetup = z.infer<typeof machineSetupSchema>;
export type WeightUnit = z.infer<typeof weightUnitSchema>;
export const dailyStepsSchema = z.object({
  date: z.iso
    .date()
    .refine(
      (date) => date >= "2000-01-01" && date <= "2100-12-31",
      "Choose a date between 2000 and 2100.",
    ),
  steps: z.number().int().min(0).max(200000),
});
export const muscleGroups = [
  "Chest",
  "Back",
  "Shoulders",
  "Quads",
  "Hamstrings",
  "Glutes",
  "Biceps",
  "Triceps",
  "Forearms",
  "Core",
  "Calves",
  "Cardio",
] as const;
export const equipmentTypes = [
  "Barbell",
  "Dumbbell",
  "Cable",
  "Machine",
  "Bodyweight",
  "Kettlebell",
  "Treadmill",
  "Stationary bike",
  "Rowing machine",
  "Elliptical",
  "Stair climber",
  "None",
] as const;
export const exerciseSchema = z.object({
  id,
  name: z.string().trim().min(1).max(100),
  muscle: z.enum(muscleGroups),
  equipment: z.enum(equipmentTypes),
  instructions: text,
  custom: z.boolean().optional(),
  tracking: z.enum(["strength", "cardio"]).optional(),
  timed: z.boolean().optional(),
});
export const setSchema = z.object({
  id,
  weight: z.number().min(0).max(2000),
  reps: z.number().int().min(0).max(999),
  // Retained only for older logs and backups; logging and progression no longer use it.
  rpe: z.number().min(1).max(10).nullable().default(null),
  kind: z.enum(["normal", "warmup", "drop", "failure"]),
  done: z.boolean(),
  recordedAt: z.number().int().nonnegative().optional(),
  duration: z.number().min(0).max(86400).optional(),
  distance: z.number().min(0).max(1000).optional(),
  entered: z
    .object({
      weight: z.boolean(),
      reps: z.boolean(),
      duration: z.boolean().optional(),
    })
    .optional(),
});
export const routineExerciseSchema = z
  .object({
    priority: z.enum(["essential", "optional"]).optional(),
    exerciseId: id,
    supersetId: id.optional(),
    sets: z.number().int().min(1).max(12),
    repMin: z.number().int().min(1).max(100),
    repMax: z.number().int().min(1).max(100),
    rest: z.number().int().min(0).max(600),
    duration: z.number().min(0).max(86400).optional(),
    notes: text,
  })
  .refine((x) => x.repMax >= x.repMin, {
    message: "Maximum reps must be at least minimum reps.",
  });
export const variationSchema = z.object({
  id,
  name: z.string().trim().min(1).max(100),
  exercises: z.array(routineExerciseSchema).max(40),
});
export const goalSchema = z.discriminatedUnion("kind", [
  z.object({
    id,
    kind: z.literal("strength"),
    exerciseId: id,
    weight: z.number().min(0).max(2000),
    reps: z.number().int().min(1).max(999),
    createdAt: z.iso.datetime(),
  }),
  z.object({
    id,
    kind: z.literal("weekly"),
    sessions: z.number().int().min(1).max(7),
    createdAt: z.iso.datetime(),
  }),
]);
export const plateProfileSchema = z.object({
  unit: weightUnitSchema,
  bar: z.number().min(0).max(100),
  plates: z
    .array(
      z.object({
        weight: z.number().min(0.01).max(100),
        pairs: z.number().int().min(0).max(20),
      }),
    )
    .min(1)
    .max(16),
});
export const gymSchema = z.object({
  id,
  name: z.string().trim().min(1).max(60),
  equipment: z.array(z.enum(equipmentTypes)).max(equipmentTypes.length),
  plateProfile: plateProfileSchema,
});
export const programSchema = z
  .object({
    id,
    name: z.string().trim().min(1).max(80),
    startsOn: z.iso
      .date()
      .refine(
        (d) => d >= "2000-01-01" && d <= "2100-12-31",
        "Choose a program date between 2000 and 2100.",
      ),
    endsOn: z.iso.date().optional(),
    weeks: z
      .array(
        z.object({
          label: z.string().trim().min(1).max(60),
          loadPercent: z.number().int().min(10).max(100),
          setsPercent: z.number().int().min(25).max(100),
        }),
      )
      .min(1)
      .max(24),
    days: z
      .array(
        z.object({
          day: z.number().int().min(0).max(6),
          routineId: id,
          rotation: z.array(id.nullable()).min(1).max(13),
        }),
      )
      .min(1)
      .max(7),
  })
  .superRefine((p, ctx) => {
    if (new Set(p.days.map((d) => d.day)).size !== p.days.length)
      ctx.addIssue({
        code: "custom",
        message: "Choose one program session per weekday.",
      });
    if (p.endsOn && p.endsOn <= p.startsOn)
      ctx.addIssue({
        code: "custom",
        message: "Program end must follow its start.",
      });
  });
export const bodyMetricNames = [
  "Waist",
  "Chest",
  "Hips",
  "Left arm",
  "Right arm",
  "Left thigh",
  "Right thigh",
  "Calf",
  "Shoulders",
  "Neck",
] as const;
export const bodyMetricSchema = z.object({
  id,
  date: z.iso.date(),
  metric: z.enum(bodyMetricNames),
  value: z.number().min(1).max(400),
  note: text,
});
export const routineSchema = z.object({
  id,
  name: z.string().trim().min(1).max(100),
  description: text,
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  days: z.array(z.number().int().min(0).max(6)).max(7),
  exercises: z.array(routineExerciseSchema).max(40),
  variations: z.array(variationSchema).max(12).optional(),
});
export const sessionTargetSchema = z
  .object({
    priority: z.enum(["essential", "optional"]).optional(),
    sets: z.number().int().min(1).max(20),
    repMin: z.number().int().min(1).max(100),
    repMax: z.number().int().min(1).max(100),
    rest: z.number().int().min(0).max(600),
    duration: z.number().min(0).max(86400).optional(),
    loadPercent: z.number().min(10).max(100).optional(),
  })
  .refine((x) => x.repMax >= x.repMin, {
    message: "Maximum reps must be at least minimum reps.",
  });
export const workoutExerciseSchema = z.object({
  exerciseId: id,
  weightAnchorSetId: id.optional(),
  tracking: z.enum(["strength", "cardio"]).optional(),
  supersetId: id.optional(),
  unit: weightUnitSchema.optional(),
  target: sessionTargetSchema.optional(),
  notes: text,
  sets: z.array(setSchema).min(1).max(20),
});
const planId = z.string().min(1).max(111);
const planDate = z.iso
  .date()
  .refine(
    (d) => d >= "2000-01-01" && d <= "2100-12-31",
    "Choose a date between 2000 and 2100.",
  );
export const planningSchema = z
  .object({
    restDays: z.array(z.number().int().min(0).max(6)).max(7),
    carryForward: z.boolean(),
    rotationStartRoutineId: id.nullable().optional(),
    restartAfterBreak: z.boolean().optional(),
    startsOn: planDate,
    exceptions: z
      .array(
        z.object({
          id: planId,
          routineId: id,
          originalDate: planDate,
          date: planDate.nullable(),
          explicit: z.boolean(),
          previousDate: planDate.optional(),
          previousExplicit: z.boolean().optional(),
          removed: z.boolean().optional(),
        }),
      )
      .max(5000),
  })
  .superRefine((p, ctx) => {
    if (new Set(p.restDays).size !== p.restDays.length)
      ctx.addIssue({ code: "custom", message: "Rest days must be unique." });
    if (new Set(p.exceptions.map((e) => e.id)).size !== p.exceptions.length)
      ctx.addIssue({
        code: "custom",
        message: "Planned session identities must be unique.",
      });
    for (const e of p.exceptions) {
      if (e.id !== `${e.routineId}@${e.originalDate}`)
        ctx.addIssue({
          code: "custom",
          message: "Invalid planned session identity.",
        });
      if (e.removed && e.date !== null)
        ctx.addIssue({
          code: "custom",
          message: "A removed session cannot have a scheduled date.",
        });
    }
  });
export type Planning = z.infer<typeof planningSchema>;
export const injurySchema = z.object({
  area: z.string().trim().max(80),
  notes: z.string().max(1000),
  cutShort: z.boolean(),
  excludeFromPerformance: z.boolean(),
  recoveredOn: z.iso.date().nullable().optional(),
});
export const workoutSchema = z.object({
  separateSession: z.boolean().optional(),
  id,
  injury: injurySchema.nullish(),
  name: z.string().trim().min(1).max(100),
  routineId: id.nullable(),
  variationId: id.optional(),
  gymId: id.optional(),
  programContext: z
    .object({
      id,
      name: z.string().max(80),
      week: z.number().int().min(1).max(24),
      label: z.string().max(60),
      loadPercent: z.number().min(10).max(100),
      setsPercent: z.number().min(25).max(100),
    })
    .optional(),
  unit: weightUnitSchema.optional(),
  plannedSessionId: planId.optional(),
  startedAt: z.iso.datetime(),
  completedAt: z.iso.datetime(),
  duration: z.number().min(0).max(604800),
  entryMode: z.enum(["live", "manual"]).optional(),
  durationRecorded: z.boolean().optional(),
  notes: text,
  exercises: z.array(workoutExerciseSchema).min(1).max(40),
  sample: z.boolean().optional(),
});
export const draftSchema = z.object({
  id,
  injury: injurySchema.nullish(),
  name: z.string().trim().min(1).max(100),
  routineId: id.nullable(),
  variationId: id.optional(),
  gymId: id.optional(),
  programContext: z
    .object({
      id,
      name: z.string().max(80),
      week: z.number().int().min(1).max(24),
      label: z.string().max(60),
      loadPercent: z.number().min(10).max(100),
      setsPercent: z.number().min(25).max(100),
    })
    .optional(),
  unit: weightUnitSchema.optional(),
  plannedSessionId: planId.optional(),
  autoRest: z.boolean().optional(),
  restEndsAt: z.number().min(0).max(1e15).optional(),
  pausedRest: z.number().min(0).max(3600).optional(),
  dismissedSuggestions: z.array(id).max(500).optional(),
  startedAt: z.iso.datetime(),
  notes: text,
  exercises: z.array(workoutExerciseSchema).max(40),
});
export const manualDraftSchema = draftSchema.extend({
  performedOn: z.iso.date(),
  finishedAt: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  durationMinutes: z.number().int().min(1).max(1440).nullable(),
});
export type ManualDraft = z.infer<typeof manualDraftSchema>;
export const stateSchema = z
  .object({
    schemaVersion: z.literal(1),
    planning: planningSchema.optional(),
    settings: z.object({
      theme: z.enum(["system", "light", "dark"]).optional(),
      unit: weightUnitSchema,
      plateProfile: plateProfileSchema.optional(),
      autoLogSets: z.boolean().optional(),
      focusMode: z.boolean().optional(),
      exercisePreferences: z
        .record(
          id,
          z.object({
            increment: z
              .object({
                value: z.number().min(0.01).max(250),
                unit: weightUnitSchema,
              })
              .nullable()
              .optional(),
            alternatives: z.array(id).max(8).optional(),
            machineSetups: z
              .record(id, machineSetupSchema.nullable())
              .refine(
                (setups) => Object.keys(setups).length <= 50,
                "Too many machine setups",
              )
              .optional(),
          }),
        )
        .refine(
          (value) => Object.keys(value).length <= 1000,
          "Too many exercise preferences",
        )
        .optional(),
      activeGymId: id.optional(),
      lengthUnit: z.enum(["cm", "in"]).optional(),
      restAlerts: z
        .object({
          sound: z.boolean(),
          vibration: z.boolean(),
          notification: z.boolean(),
        })
        .optional(),
      distanceUnit: z.enum(["km", "mi"]).optional(),
      equipment: z
        .array(z.enum(equipmentTypes))
        .max(equipmentTypes.length)
        .optional(),
      reportUnit: weightUnitSchema.optional(),
      bodyweightUnit: weightUnitSchema.optional(),
      weeklyGoal: z.number().int().min(1).max(7),
      dailyStepGoal: z.number().int().min(1).max(200000).optional(),
      defaultRest: z.number().int().min(0).max(600),
      increment: z.number().min(0.1).max(20),
    }),
    routines: z.array(routineSchema).max(100),
    routineRevisions: z
      .array(
        z.object({
          id,
          routineId: id,
          savedAt: z.iso.datetime(),
          routine: routineSchema,
        }),
      )
      .max(50)
      .optional(),
    goals: z.array(goalSchema).max(50).optional(),
    gyms: z.array(gymSchema).max(12).optional(),
    programs: z.array(programSchema).max(24).optional(),
    bodyMetrics: z.array(bodyMetricSchema).max(5000).optional(),
    deletedWorkouts: z
      .array(z.object({ workout: workoutSchema, deletedAt: z.iso.datetime() }))
      .max(20)
      .optional(),
    workouts: z.array(workoutSchema).max(5000),
    customExercises: z.array(exerciseSchema).max(300),
    measurements: z
      .array(
        z.object({
          id,
          date: z.iso.date(),
          weight: z.number().min(1).max(650),
          note: text,
        }),
      )
      .max(5000),
    dailySteps: z.array(dailyStepsSchema).max(20000).optional(),
    draft: draftSchema.nullable(),
    manualDraft: manualDraftSchema.nullable().optional(),
    historyEdit: z
      .object({
        workoutId: id,
        draft: manualDraftSchema.extend({
          durationMinutes: z.number().int().min(1).max(10080).nullable(),
        }),
      })
      .nullable()
      .optional(),
  })
  .superRefine((s, ctx) => {
    if (
      new Set(s.dailySteps?.map((entry) => entry.date)).size !==
      (s.dailySteps?.length ?? 0)
    )
      ctx.addIssue({
        code: "custom",
        path: ["dailySteps"],
        message: "Only one step total is allowed per day.",
      });
    for (const [key, rows] of [
      ["routines", s.routines],
      ["routineRevisions", s.routineRevisions ?? []],
      ["goals", s.goals ?? []],
      ["gyms", s.gyms ?? []],
      ["programs", s.programs ?? []],
      ["bodyMetrics", s.bodyMetrics ?? []],
      ["workouts", s.workouts],
      ["customExercises", s.customExercises],
      ["measurements", s.measurements],
    ] as const) {
      if (new Set(rows.map((x) => x.id)).size !== rows.length)
        ctx.addIssue({
          code: "custom",
          path: [key],
          message: "Duplicate IDs are not allowed.",
        });
    }
    const deleted = s.deletedWorkouts ?? [];
    if (
      new Set(deleted.map((x) => x.workout.id)).size !== deleted.length ||
      deleted.some((x) => s.workouts.some((w) => w.id === x.workout.id))
    )
      ctx.addIssue({
        code: "custom",
        message:
          "Deleted workout identities must be unique and separate from active history.",
      });
    for (const r of s.routines)
      if (
        new Set(r.variations?.map((v) => v.id)).size !==
        (r.variations?.length ?? 0)
      )
        ctx.addIssue({
          code: "custom",
          message: "Variation IDs must be unique within a routine.",
        });
    for (const rows of [
      ...s.routines.flatMap((r) => [
        r.exercises,
        ...(r.variations?.map((v) => v.exercises) ?? []),
      ]),
      ...[...s.workouts, ...deleted.map((x) => x.workout)].map(
        (w) => w.exercises,
      ),
      ...(s.draft ? [s.draft.exercises] : []),
      ...(s.manualDraft ? [s.manualDraft.exercises] : []),
      ...(s.historyEdit ? [s.historyEdit.draft.exercises] : []),
    ]) {
      if (new Set(rows.map((e) => e.exerciseId)).size !== rows.length)
        ctx.addIssue({
          code: "custom",
          message: "Each movement can appear only once per routine or workout.",
        });
    }
    for (const w of [...s.workouts, ...deleted.map((x) => x.workout)])
      for (const e of w.exercises)
        if (
          e.tracking === "cardio" &&
          e.sets.some(
            (row) =>
              row.done &&
              ((row.duration ?? 0) <= 0 || row.weight !== 0 || row.reps !== 0),
          )
        )
          ctx.addIssue({
            code: "custom",
            message:
              "A cardio interval needs a positive time and cannot include lifting weights or reps.",
          });
    for (const [i, w] of [
      ...s.workouts,
      ...deleted.map((x) => x.workout),
    ].entries())
      if (
        !w.exercises.some((e) =>
          e.sets.some(
            (x) =>
              x.done &&
              (e.tracking === "cardio" ? (x.duration ?? 0) > 0 : x.reps > 0),
          ),
        )
      )
        ctx.addIssue({
          code: "custom",
          path: ["workouts", i],
          message: "A workout needs a completed set.",
        });
  });
export type Exercise = z.infer<typeof exerciseSchema>;
export type Routine = z.infer<typeof routineSchema>;
export type RoutineExercise = z.infer<typeof routineExerciseSchema>;
export type Workout = z.infer<typeof workoutSchema>;
export type WorkoutExercise = z.infer<typeof workoutExerciseSchema>;
export type SetEntry = z.infer<typeof setSchema>;
export type Draft = z.infer<typeof draftSchema>;
export type AppState = z.infer<typeof stateSchema>;
export { uid } from "./id";

export type RoutineVariation = z.infer<typeof variationSchema>;
export type TrainingGoal = z.infer<typeof goalSchema>;
export type PlateProfile = z.infer<typeof plateProfileSchema>;

export type GymProfile = z.infer<typeof gymSchema>;
export type TrainingProgram = z.infer<typeof programSchema>;
export type BodyMetric = z.infer<typeof bodyMetricSchema>;
