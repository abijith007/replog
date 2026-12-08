import { addDays, dayDate } from "@/lib/planning";

const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default function TrainingHeatmap({
  from,
  through,
  workoutCount,
  onDay,
  today,
  selectedDay,
  controls,
}: {
  from: string;
  through: string;
  workoutCount: (date: string) => number;
  onDay: (date: string) => void;
  today?: string;
  selectedDay?: string | null;
  controls?: string;
}) {
  const start = addDays(from, -dayDate(from).getDay());
  const end = addDays(through, 6 - dayDate(through).getDay());
  const dates: string[] = [];
  for (let date = start; date <= end; date = addDays(date, 1)) {
    dates.push(date);
  }

  return (
    <>
      <div className="training-heatmap-grid" role="group" aria-label="Workouts by day">
        {weekdays.map((day) => <span className="heatmap-weekday" key={day}>{day}</span>)}
        {dates.map((date) => {
          if (date < from || date > through) {
            return <span key={date} aria-hidden="true" />;
          }
          const day = dayDate(date);
          const count = workoutCount(date);
          const current = date === today ? "date" : undefined;
          if (!count) {
            return (
              <span key={date} className="heatmap-day" aria-hidden={!current}
                aria-current={current} data-future={today && date > today}>
                {day.getDate()}
              </span>
            );
          }
          const dateLabel = day.toLocaleDateString(undefined, { month: "short", day: "numeric" });
          return (
            <button key={date} type="button" className="heatmap-day"
              data-workouts={Math.min(count, 3)}
              aria-label={`${dateLabel}, ${count} ${count === 1 ? "workout" : "workouts"}`}
              aria-current={current}
              aria-controls={controls}
              aria-pressed={selectedDay === undefined ? undefined : selectedDay === date}
              onClick={() => onDay(date)}>
              <span>{day.getDate()}</span>
              {count > 1 && <small aria-hidden="true">{count}×</small>}
            </button>
          );
        })}
      </div>
      <div className="training-heatmap-legend" aria-label="Workouts per day">
        <span>Workouts per day</span>
        {[1, 2, 3].map((count) => (
          <span key={count}><i data-workouts={count} aria-hidden="true" />{count}{count === 3 ? "+" : ""}</span>
        ))}
      </div>
    </>
  );
}
