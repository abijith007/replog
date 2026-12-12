"use client";
import { localDate } from "@/lib/training";
import { addDays } from "@/lib/planning";

export default function QuickDates({
  value,
  onChange,
  today = localDate(),
}: {
  value: string;
  onChange: (date: string) => void;
  today?: string;
}) {
  return (
    <div
      className="quick-date-shortcuts"
      role="group"
      aria-label="Quick date selection"
    >
      {[
        { label: "Today", date: today },
        { label: "Yesterday", date: addDays(today, -1) },
      ].map(({ label, date }) => (
        <button
          key={label}
          type="button"
          className="text-btn"
          aria-pressed={value === date}
          onClick={() => onChange(date)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
