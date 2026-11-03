"use client";
import { useEffect, useRef, useState } from "react";
import { Download, Share2 } from "lucide-react";
import type { AppState, Exercise, Workout } from "@/lib/model";
import { workoutCardContent, type CardOptions } from "@/lib/workout-card";
import { Modal } from "./ui";
export default function WorkoutShareCard({
  state,
  workout,
  exercises,
  onClose,
}: {
  state: AppState;
  workout: Workout;
  exercises: Exercise[];
  onClose: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null),
    [options, setOptions] = useState<CardOptions>({
      mode: "session",
      exerciseId:
        workout.exercises.find((e) => e.tracking !== "cardio")?.exerciseId ??
        "",
      showTitle: true,
      showDate: false,
      showDuration: true,
      showExercises: true,
      showWeights: false,
    }),
    [renderedKey, setRenderedKey] = useState(""),
    [error, setError] = useState("");
  const content = workoutCardContent(workout, state, exercises, options);
  const contentKey = JSON.stringify(content),
    ready = renderedKey === contentKey;
  useEffect(() => {
    let active = true;
    setRenderedKey("");
    void document.fonts.ready.then(() => {
      if (!active) return;
      const ctx = canvas.current?.getContext("2d");
      if (!ctx) return;
      const w = 1080,
        h = 1350;
      ctx.fillStyle = "#1d1e23";
      ctx.fillRect(0, 0, w, h);
      const gradient = ctx.createRadialGradient(950, 50, 0, 900, 100, 750);
      gradient.addColorStop(0, "#693e2c");
      gradient.addColorStop(1, "#1d1e23");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, w, h);
      const text = (
        value: string,
        x: number,
        y: number,
        size: number,
        color = "#f8f2ed",
        weight = 500,
        max = 920,
      ) => {
        ctx.font = `${weight} ${size}px "DM Sans Variable", sans-serif`;
        ctx.fillStyle = color;
        let line = value;
        while (ctx.measureText(line).width > max && line.length > 1)
          line = line.slice(0, -2) + "…";
        ctx.fillText(line, x, y);
      };
      ctx.save();
      ctx.translate(96, 104);
      ctx.rotate(-0.55);
      ctx.fillStyle = "#ff975e";
      for (const x of [-28, 20]) {
        ctx.fillRect(x, -21, 9, 42);
      }
      ctx.fillStyle = "#ffd9bd";
      ctx.fillRect(-25, -4, 50, 8);
      ctx.restore();
      text("RepLog", 145, 120, 42, "#fff5ee", 750);
      text(content.eyebrow, 80, 235, 23, "#ffab7f", 650);
      const words = content.title.split(/\s+/);
      let line = "",
        lines: string[] = [];
      ctx.font = '750 74px "DM Sans Variable", sans-serif';
      for (const word of words) {
        if (ctx.measureText((line + " " + word).trim()).width > 900 && line) {
          lines.push(line);
          line = word;
        } else line = (line + " " + word).trim();
      }
      if (line) lines.push(line);
      lines
        .slice(0, 2)
        .forEach((l, i) => text(l, 80, 335 + i * 86, 74, "#fff6ef", 750));
      let y = lines.length > 1 ? 495 : 420;
      if (content.date) {
        text(content.date, 80, y, 27, "#cec0b8");
        y += 58;
      }
      if (content.highlight) {
        text(content.highlight, 80, y + 120, 65, "#ffab7f", 700);
        y += 270;
      } else {
        ctx.fillStyle = "#ffffff13";
        ctx.fillRect(80, y, 920, 2);
        y += 68;
        text(content.count, 80, y, 25, "#eed6c4", 650);
        if (content.duration)
          text(content.duration, 760, y, 25, "#eed6c4", 650, 230);
        y += 70;
        const rowStep = Math.min(
          105,
          Math.floor(
            (1180 - y) /
              Math.max(1, content.rows.length + (content.more ? 0.5 : 0)),
          ),
        );
        for (const row of content.rows) {
          text(row.title, 80, y, 30, "#fff6ef", 650);
          text(row.detail, 80, y + 39, 22, "#c6b8b1", 450);
          y += rowStep;
        }
        if (content.more)
          text(`+ ${content.more} more exercises`, 80, y, 23, "#c6b8b1");
      }
      ctx.fillStyle = "#ff975e";
      ctx.fillRect(80, 1214, 920, 3);
      text("Every session counts.", 80, 1273, 25, "#d4c2b7", 500);
      text("REPLOG", 865, 1273, 20, "#ffab7f", 700, 145);
      setRenderedKey(contentKey);
    });
    return () => {
      active = false;
    };
  }, [state, workout, exercises, options]);
  async function exportCard(share: boolean) {
    if (!ready) return;
    setError("");
    try {
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.current?.toBlob(
          (b) =>
            b ? resolve(b) : reject(new Error("Unable to render the image.")),
          "image/png",
        ),
      );
      const file = new File([blob], "replog-workout.png", {
        type: "image/png",
      });
      if (share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: "RepLog workout" });
        return;
      }
      const url = URL.createObjectURL(blob),
        a = document.createElement("a");
      a.href = url;
      a.download = file.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError"))
        setError(
          e instanceof Error ? e.message : "Unable to export this card.",
        );
    }
  }
  return (
    <Modal
      title="Share your workout"
      subtitle="Choose what appears. Account details, notes and progress photos are never included."
      onClose={onClose}
      wide
    >
      <div className="workout-share-layout">
        <div className="share-card-preview">
          <canvas
            ref={canvas}
            width={1080}
            height={1350}
            role="img"
            aria-label={`Workout share card preview: ${content.title}. ${content.count}. ${content.highlight}`}
          />
        </div>
        <div className="share-card-controls">
          <label>
            Card style
            <select
              aria-label="Workout card style"
              value={options.mode}
              onChange={(e) =>
                setOptions({
                  ...options,
                  mode: e.target.value as CardOptions["mode"],
                })
              }
            >
              <option value="session">Workout summary</option>
              {!!options.exerciseId && (
                <option value="lift">Lift / personal record</option>
              )}
            </select>
          </label>
          {options.mode === "lift" && (
            <label>
              Lift
              <select
                aria-label="Share card lift"
                value={options.exerciseId}
                onChange={(e) =>
                  setOptions({ ...options, exerciseId: e.target.value })
                }
              >
                {workout.exercises
                  .filter((e) => e.tracking !== "cardio")
                  .map((e) => (
                    <option key={e.exerciseId} value={e.exerciseId}>
                      {exercises.find((x) => x.id === e.exerciseId)?.name}
                    </option>
                  ))}
              </select>
            </label>
          )}
          <div className="preference-checks">
            {(
              [
                "showTitle",
                "showDate",
                "showDuration",
                "showExercises",
                "showWeights",
              ] as const
            ).map((key) => (
              <label key={key}>
                <input
                  type="checkbox"
                  checked={options[key]}
                  onChange={(e) =>
                    setOptions({ ...options, [key]: e.target.checked })
                  }
                />
                <span>
                  {
                    {
                      showTitle: "Workout title",
                      showDate: "Workout date",
                      showDuration: "Duration",
                      showExercises: "Exercise names",
                      showWeights: "Actual weights / distance",
                    }[key]
                  }
                </span>
              </label>
            ))}
          </div>
          <p className="fineprint">
            Only the image shown here is exported. Nothing is posted
            automatically.
          </p>
          <button
            className="btn primary full"
            disabled={!ready}
            onClick={() => void exportCard(false)}
          >
            <Download size={16} />
            Download image
          </button>
          <button
            className="btn secondary full"
            disabled={!ready}
            onClick={() => void exportCard(true)}
          >
            <Share2 size={16} />
            Share image
          </button>
          {error && (
            <p role="alert" className="form-error">
              {error}
            </p>
          )}
        </div>
      </div>
    </Modal>
  );
}
