"use client";
import { useId, useState } from "react";
import { focusChartControl } from "./chart-selection";
import { muscleGroups, type Exercise } from "@/lib/model";

export type Muscle = Exclude<Exercise["muscle"], "Cardio">;
type Region = { muscle: Muscle; paths: string[] };
const muscles = muscleGroups.filter((muscle) => muscle !== "Cardio");
const shoulders: Region = {
  muscle: "Shoulders",
  paths: ["M48 60Q35 61 30 77L27 92L41 97L49 80L54 65Z"],
};
const forearms: Region = {
  muscle: "Forearms",
  paths: [
    "M15 139L22 143L18 167L10 166L11 155Z",
    "M24 143L29 145L24 159L20 170L19 167Z",
  ],
};
const front: Region[] = [
  shoulders,
  { muscle: "Chest", paths: ["M54 62L77 71L78 98Q64 104 48 92L45 80Z"] },
  {
    muscle: "Biceps",
    paths: ["M27 96L40 101L37 119Q32 134 25 140L18 132L22 112Z"],
  },
  forearms,
  {
    muscle: "Core",
    paths: [
      "M65 107L77 108L77 120L64 119Z",
      "M64 122L77 123L77 135L64 134Z",
      "M64 137L77 138L77 150L67 156L63 148Z",
      "M50 102L61 107L60 142L65 157L52 148L48 122Z",
    ],
  },
  {
    muscle: "Quads",
    paths: [
      "M48 171Q58 168 71 178L76 204L68 239L56 242L50 215Z",
      "M48 178L52 217L53 237L48 228L44 197Z",
    ],
  },
];
const back: Region[] = [
  shoulders,
  {
    muscle: "Back",
    paths: [
      "M65 51L77 61L77 99L49 100L45 80L51 64Z",
      "M49 104L77 103L77 147L65 155L51 143L47 122Z",
    ],
  },
  { muscle: "Triceps", paths: ["M27 96L40 101L37 121L26 140L18 133L21 113Z"] },
  forearms,
  { muscle: "Glutes", paths: ["M51 150L77 155L78 177Q66 191 49 180L45 168Z"] },
  {
    muscle: "Hamstrings",
    paths: [
      "M48 186Q59 191 72 181L76 206L69 239L56 242L50 215Z",
      "M47 185L51 215L53 237L48 229L44 198Z",
    ],
  },
  {
    muscle: "Calves",
    paths: [
      "M54 250Q48 259 49 269Q49 280 57 289L61 293L65 275L65 250L60 255Z",
      "M66 249L70 251L69 270L65 284L63 286L67 266Z",
    ],
  },
];

export default function MuscleFigure({
  counts = {},
  selected: controlledSelection,
  onSelect,
  periodLabel = "this week",
  showControls = true,
  interactive = true,
}: {
  counts?: Partial<Record<Muscle, number>>;
  selected?: Muscle | "";
  onSelect?: (muscle: Muscle) => void;
  periodLabel?: string;
  showControls?: boolean;
  interactive?: boolean;
}) {
  const [localSelection, setLocalSelection] = useState<Muscle | "">("");
  const selected = controlledSelection ?? localSelection;
  const setSelected = (muscle: Muscle | "") => {
    setLocalSelection(muscle);
    if (muscle) onSelect?.(muscle);
  };
  const selectId = useId();
  const max = Math.max(1, ...Object.values(counts).map((value) => value ?? 0));
  const count = (muscle: Muscle) => counts[muscle] ?? 0;
  const setLabel = (muscle: Muscle) =>
    `${count(muscle)} working ${count(muscle) === 1 ? "set" : "sets"}`;
  const fill = (muscle: Muscle) => {
    if (count(muscle) === 0) return selected === muscle ? "#fff1e7" : "#e8e5e9";
    const ratio = count(muscle) / max;
    return ratio > 0.66 ? "#c35c30" : ratio > 0.33 ? "#e29871" : "#f0c7ae";
  };
  return (
    <div className="muscle-map">
      <div className="muscle-map-figures">
        {(["Front", "Back"] as const).map((view) => (
          <div key={view} className="muscle-map-view">
            <svg
              viewBox="0 0 160 324"
              role="group"
              aria-label={`${view} muscle map`}
            >
              <g
                fill="#f0edf0"
                stroke="#cfc8cf"
                strokeWidth="1"
                strokeLinejoin="round"
              >
                <ellipse cx="80" cy="24" rx="15" ry="19" />
                <path d="M70 42L90 42L96 55L80 65L64 55Z" />
                <path d="M63 54Q55 57 48 59L40 80L44 112L48 139L44 161Q41 174 43 192L49 237L51 250L51 279L54 300L48 309Q42 312 43 317L64 317L68 305L70 279L74 250L80 209L86 250L90 279L92 305L96 317L117 317Q118 312 112 309L106 300L109 279L109 250L111 237L117 192Q119 174 116 161L112 139L116 112L120 80L112 59Q105 57 97 54L80 64Z" />
                <path d="M47 59Q31 61 27 76L18 107L13 137L6 168L10 182L18 184L24 172L24 159L32 141L40 123L45 99L51 79Z" />
                <path d="M113 59Q129 61 133 76L142 107L147 137L154 168L150 182L142 184L136 172L136 159L128 141L120 123L115 99L109 79Z" />
              </g>
              {(view === "Front" ? front : back).map(({ muscle, paths }) => (
                <g
                  key={muscle}
                  role={interactive ? "button" : undefined}
                  tabIndex={interactive ? 0 : undefined}
                  aria-label={
                    interactive
                      ? `${muscle}, ${setLabel(muscle)} ${periodLabel}`
                      : undefined
                  }
                  aria-pressed={interactive ? selected === muscle : undefined}
                  className="muscle-map-region"
                  fill={fill(muscle)}
                  stroke={selected === muscle ? "#873c21" : "#fffdfc"}
                  strokeWidth={selected === muscle ? 1.8 : 1.2}
                  onClick={
                    interactive
                      ? (event) => {
                          focusChartControl(event.currentTarget);
                          setSelected(muscle);
                        }
                      : undefined
                  }
                  onKeyDown={(event) => {
                    if (
                      interactive &&
                      (event.key === "Enter" || event.key === " ")
                    ) {
                      event.preventDefault();
                      setSelected(muscle);
                    }
                  }}
                >
                  <title>
                    {muscle}: {setLabel(muscle)}
                  </title>
                  {paths.map((path, index) => (
                    <g key={index}>
                      <path d={path} />
                      <path d={path} transform="translate(160 0) scale(-1 1)" />
                    </g>
                  ))}
                </g>
              ))}
              <g
                fill="none"
                stroke="#c9c1c9"
                strokeWidth="1"
                strokeLinecap="round"
                pointerEvents="none"
              >
                <path d="M53 244Q60 248 68 244M92 244Q100 248 107 244M16 143L25 147M135 147L144 143" />
                {view === "Front" ? (
                  <path d="M57 256L59 287M101 287L103 256M79 158L80 166L81 158" />
                ) : (
                  <path d="M80 69V146M57 290L60 303M100 303L103 290" />
                )}
              </g>
            </svg>
            <span className="muscle-map-view-label">{view}</span>
          </div>
        ))}
      </div>
      <div className="muscle-map-legend">
        <span>
          <i />
          No sets
        </span>
        <span>
          <i />
          More sets
        </span>
      </div>
      {showControls && (
        <>
          <label className="muscle-map-select" htmlFor={selectId}>
            Explore a muscle
          </label>
          <select
            id={selectId}
            value={selected}
            onChange={(event) => setSelected(event.target.value as Muscle | "")}
          >
            <option value="">Choose a muscle…</option>
            {muscles.map((muscle) => (
              <option key={muscle} value={muscle}>
                {muscle}
              </option>
            ))}
          </select>
          <p className="muscle-map-readout" role="status">
            {selected ? (
              <>
                <strong>{selected}</strong>
                <span>
                  {setLabel(selected)} {periodLabel}
                </span>
              </>
            ) : (
              "Select a region to see its working sets."
            )}
          </p>
        </>
      )}
    </div>
  );
}
