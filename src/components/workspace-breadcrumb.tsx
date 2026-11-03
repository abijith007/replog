"use client";
import { ChevronRight } from "lucide-react";

const labels: Record<string, string> = {
  overview: "Home",
  profile: "Profile",
  routines: "Routines",
  exercises: "Exercises",
  history: "History",
  progress: "Progress",
  settings: "Settings",
  workout: "Active workout",
  "manual-workout": "Log completed workout",
  "edit-workout": "Edit workout",
};

export default function WorkspaceBreadcrumb({
  page,
  onNavigate,
}: {
  page: string;
  onNavigate: (page: string) => void;
}) {
  const historyParent = page === "edit-workout" || page === "manual-workout";
  return (
    <nav className="breadcrumb" aria-label="Breadcrumb">
      <ol>
        <li>
          <button
            type="button"
            title="Go to overview"
            onClick={() => onNavigate("overview")}
          >
            Your workspace
          </button>
        </li>
        {historyParent && (
          <li>
            <ChevronRight size={13} aria-hidden="true" />
            <button type="button" onClick={() => onNavigate("history")}>
              History
            </button>
          </li>
        )}
        <li>
          <ChevronRight size={13} aria-hidden="true" />
          <span aria-current="page">{labels[page] ?? "Overview"}</span>
        </li>
      </ol>
    </nav>
  );
}
