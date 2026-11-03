import { performanceEligible } from "./workout-context";
import { progressionIncrement } from "./exercise-preferences";
import { scaleSuggestedLoad } from "./units";
import type {
  AppState,
  Draft,
  Exercise,
  Routine,
  Workout,
  WorkoutExercise,
} from "./model";
import {
  createWorkoutExercise,
  localDate,
  progression,
  weekStart,
} from "./training";
import { addDays, nextPlannedSession, planningFor } from "./planning";
import { makeDraft } from "./training";
import { EXERCISES } from "./exercises";

const working = (e: WorkoutExercise) =>
  e.sets.filter(
    (s) =>
      s.done &&
      s.kind !== "warmup" &&
      (e.tracking === "cardio" ? (s.duration ?? 0) > 0 : s.reps > 0),
  );
/** Only completed, real history available at the time of the suggestion. */
export function insightHistory(state: AppState, now = new Date()): Workout[] {
  return state.workouts
    .filter(
      (w) =>
        !w.sample &&
        new Date(w.startedAt) <= now &&
        new Date(w.completedAt) <= now &&
        w.exercises.some((e) => working(e).length),
    )
    .sort(
      (a, b) =>
        Date.parse(b.startedAt) - Date.parse(a.startedAt) ||
        Date.parse(b.completedAt) - Date.parse(a.completedAt) ||
        a.id.localeCompare(b.id),
    );
}

export function trainingInsights(
  state: AppState,
  exercises: Exercise[],
  now = new Date(),
) {
  const history = insightHistory(state, now);
  const cutoff = addDays(localDate(now), -89);
  const recent = history.filter((w) => localDate(w.startedAt) >= cutoff);
  const movements = exercises
    .filter((e) => e.tracking !== "cardio")
    .flatMap((exercise) => {
      // Distinct training days avoid treating split entries from one session as a trend.
      const days = (patternsOnly: boolean) => {
        const seen = new Set<string>();
        return recent
          .filter(
            (w) =>
              performanceEligible(w) &&
              (!patternsOnly ||
                !w.programContext ||
                (w.programContext.loadPercent === 100 &&
                  w.programContext.setsPercent === 100)),
          )
          .flatMap((w) => {
            const e = w.exercises.find((e) => e.exerciseId === exercise.id);
            const date = localDate(w.startedAt);
            if (
              !e ||
              e.target?.duration ||
              !working(e).length ||
              seen.has(date)
            )
              return [];
            seen.add(date);
            return [{ workout: w, sets: working(e) }];
          });
      };
      const loggedDays = days(false),
        entries = days(true);
      if (!loggedDays.length) return [];
      const last = entries[0] ?? loggedDays[0],
        comparable = entries.slice(0, 3);
      const normal = comparable.every((e) =>
        e.sets.every(
          (s) =>
            s.kind === "normal" &&
            s.weight > 0 &&
            Math.abs(s.weight - last.sets[0].weight) < 0.001,
        ),
      );
      const sameCount = comparable.every(
        (e) => e.sets.length === last.sets.length,
      );
      const totals = comparable.map((e) =>
        e.sets.reduce((n, s) => n + s.reps, 0),
      );
      const pattern =
        comparable.length === 3 && normal && sameCount
          ? totals[0] > totals[1] && totals[1] >= totals[2]
            ? ("building" as const)
            : totals[0] < totals[1] && totals[1] <= totals[2]
              ? ("declining" as const)
              : totals.every((n) => n === totals[0])
                ? ("repeating" as const)
                : null
          : null;
      return [
        {
          exercise,
          entries,
          pattern,
          totals,
          weight: last.sets[0].weight,
          sets: last.sets.length,
          snapshots: loggedDays.slice(0, 3).map(({ workout, sets }) => ({
            workout,
            sets: sets.length,
            reps: sets.reduce((n, s) => n + s.reps, 0),
            minLoad: Math.min(...sets.map((s) => s.weight)),
            maxLoad: Math.max(...sets.map((s) => s.weight)),
          })),
        },
      ];
    });
  const start = localDate(weekStart(now));
  const weeks = Array.from({ length: 4 }, (_, i) => {
    const from = addDays(start, -7 * (4 - i)),
      through = addDays(from, 7);
    return {
      from,
      count: history.filter(
        (w) =>
          localDate(w.startedAt) >= from && localDate(w.startedAt) < through,
      ).length,
    };
  });
  const coverage = exercises
    .filter((e) => e.tracking !== "cardio")
    .reduce<Record<string, number>>((out, e) => {
      const count = history
        .filter((w) => localDate(w.startedAt) >= addDays(localDate(now), -13))
        .reduce(
          (n, w) =>
            n +
            w.exercises
              .filter((x) => x.exerciseId === e.id)
              .reduce((a, x) => a + working(x).length, 0),
          0,
        );
      if (count) out[e.muscle] = (out[e.muscle] ?? 0) + count;
      return out;
    }, {});
  const fortnight = history.filter(
    (w) => localDate(w.startedAt) >= addDays(localDate(now), -13),
  );
  const activity = {
    workouts: fortnight.length,
    days: new Set(fortnight.map((w) => localDate(w.startedAt))).size,
    sets: fortnight.reduce(
      (n, w) =>
        n +
        w.exercises.filter((e) => e.tracking !== "cardio").flatMap(working)
          .length,
      0,
    ),
    muscles: Object.keys(coverage).length,
    cardioMinutes: fortnight.reduce(
      (n, w) =>
        n +
        w.exercises
          .filter((e) => e.tracking === "cardio")
          .flatMap(working)
          .reduce((a, s) => a + (s.duration ?? 0) / 60, 0),
      0,
    ),
  };
  return { history, movements, weeks, coverage, activity };
}

/** Keep the user's calendar authoritative. With no plan, rotate their own routines. */
export function suggestedSession(state: AppState, now = new Date()) {
  const history = insightHistory(state, now);
  const safeState = { ...state, workouts: history };
  const planned = nextPlannedSession(safeState, now);
  if (planned)
    return {
      routine: planned.routine,
      plannedSessionId: planned.id,
      date: planned.date!,
      reason:
        planned.originalDate !== planned.date
          ? "An unfinished or moved session is next in your calendar."
          : "This is the next session in your calendar.",
    };
  const routine = [...state.routines].sort((a, b) => {
    const last = (r: Routine) =>
      history.find((w) => w.routineId === r.id)?.startedAt ?? "";
    return last(a).localeCompare(last(b)) || a.name.localeCompare(b.name);
  })[0];
  const rest = planningFor(state, now).restDays.includes(now.getDay());
  return routine
    ? {
        routine,
        plannedSessionId: undefined,
        date: null,
        reason: rest
          ? "Today is a rest day in your plan. Preview a routine for whenever you choose to train."
          : "No upcoming session is scheduled. This routine has the oldest log, or has not been logged yet.",
      }
    : null;
}

// Keep full workouts for evidence links; only usable sets enter load suggestions.
function loadHistory(state: AppState, now: Date) {
  return insightHistory(state, now).map((w) => ({
    ...w,
    exercises: w.exercises
      .map((e) => ({ ...e, sets: working(e) }))
      .filter((e) => e.sets.length),
  }));
}

export type SuggestedLineup = "routine" | "last-session";
export function sessionSuggestion(
  state: AppState,
  routineId: string,
  lineup: SuggestedLineup,
  now = new Date(),
) {
  const routine = state.routines.find((r) => r.id === routineId);
  if (!routine) return null;
  const history = loadHistory(state, now);
  const planned = nextPlannedSession(state, now);
  const occurrence = planned?.routineId === routine.id ? planned : undefined;
  const template =
    routine.variations?.find((v) => v.id === occurrence?.variationId)
      ?.exercises ?? routine.exercises;
  const context = occurrence?.programContext;
  const latest = history.find(
    (w) => performanceEligible(w) && w.routineId === routine.id,
  );
  const fromLast = lineup === "last-session" && !!latest;
  const targets: {
    exerciseId: string;
    supersetId?: string;
    target: NonNullable<WorkoutExercise["target"]>;
    notes: string;
  }[] = fromLast
    ? latest.exercises
        .filter((e) => working(e).length)
        .map((e) => {
          const current = template.find((x) => x.exerciseId === e.exerciseId);
          return {
            exerciseId: e.exerciseId,
            supersetId: e.supersetId,
            target:
              (latest.programContext &&
              (latest.programContext.loadPercent < 100 ||
                latest.programContext.setsPercent < 100) &&
              current
                ? { ...current }
                : e.target
                  ? { ...e.target, loadPercent: undefined }
                  : undefined) ??
              (current
                ? {
                    sets: current.sets,
                    repMin: current.repMin,
                    repMax: current.repMax,
                    rest: current.rest,
                    ...(current.duration ? { duration: current.duration } : {}),
                  }
                : {
                    sets: Math.min(20, working(e).length),
                    repMin: 8,
                    repMax: 12,
                    rest: state.settings.defaultRest,
                  }),
            notes: current?.notes ?? "",
          };
        })
    : template.map((e) => ({
        exerciseId: e.exerciseId,
        supersetId: e.supersetId,
        target: {
          sets: e.sets,
          repMin: e.repMin,
          repMax: e.repMax,
          rest: e.rest,
          ...(e.duration ? { duration: e.duration } : {}),
        },
        notes: e.notes,
      }));
  return {
    routine,
    latest: state.workouts.find((w) => w.id === latest?.id),
    fromLast,
    items: targets.map((e) => {
      const advice = progression(
        history,
        { ...e.target, exerciseId: e.exerciseId, notes: e.notes },
        progressionIncrement(state, e.exerciseId),
      );
      const cardio =
        [...EXERCISES, ...state.customExercises].find(
          (x) => x.id === e.exerciseId,
        )?.tracking === "cardio";
      return {
        ...e,
        target:
          context && !cardio
            ? {
                ...e.target,
                sets: Math.max(
                  1,
                  Math.ceil((e.target.sets * context.setsPercent) / 100),
                ),
                loadPercent: context.loadPercent,
              }
            : e.target,
        progression: {
          ...advice,
          weight:
            !cardio && context
              ? scaleSuggestedLoad(
                  advice.weight,
                  context.loadPercent,
                  state.settings.unit,
                )
              : advice.weight,
          ...(context && !cardio
            ? {
                detail:
                  advice.detail +
                  ` Program week ${context.week}: ${context.loadPercent}% load and ${context.setsPercent}% sets.`,
              }
            : {}),
        },
      };
    }),
  };
}

/** Start once; preserve both existing drafts and the saved routine template. */
export function startSuggestedSession(
  state: AppState,
  routineId: string,
  lineup: SuggestedLineup,
  now = new Date(),
): AppState {
  if (state.draft) return state;
  const suggestion = sessionSuggestion(state, routineId, lineup, now);
  if (!suggestion) return state;
  const history = loadHistory(state, now);
  const next = suggestedSession(state, now);
  const planned = nextPlannedSession(state, now);
  const context =
    planned?.routineId === routineId ? planned.programContext : undefined;
  const draft: Draft = {
    ...(context
      ? {
          programContext: context,
          ...(planned?.variationId ? { variationId: planned.variationId } : {}),
        }
      : {}),
    ...makeDraft({ ...state, workouts: history }, routineId),
    ...(planned?.routineId === routineId && planned.variationId
      ? {
          variationId: planned.variationId,
          name:
            suggestion.routine.variations?.find(
              (v) => v.id === planned.variationId,
            )?.name ?? suggestion.routine.name,
        }
      : {}),
    startedAt: now.toISOString(),
    exercises: suggestion.items.map((e) => ({
      ...createWorkoutExercise(
        { ...state, workouts: history },
        e.exerciseId,
        e.target,
      ),
      notes: e.notes,
      ...(e.supersetId ? { supersetId: e.supersetId } : {}),
    })),
    // The explicit "start now" action fulfills this selected calendar occurrence,
    // even when training early. Never attach another routine's occurrence.
    ...(next?.routine.id === routineId && next.plannedSessionId
      ? { plannedSessionId: next.plannedSessionId }
      : {}),
  };
  return { ...state, draft };
}
