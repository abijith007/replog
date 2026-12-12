"use client";
import { useEffect, useState, useRef, useId } from "react";
import { Camera, Download, Plus, Ruler, Trash2, X } from "lucide-react";
import {
  type AppState,
  type BodyMetric,
  bodyMetricNames,
  bodyMetricSchema,
  uid,
} from "@/lib/model";
import { localDate } from "@/lib/training";
import { toCm, toLengthDisplay } from "@/lib/units";
import { Modal, num, Chart } from "./ui";
import NumberField from "./number-field";
import EntryUndo from "./entry-undo";
import { restoreDeletedEntry } from "@/lib/entry-recovery";
type Photo = {
  id: string;
  date: string;
  view: string;
  note: string;
  bytes: number;
  createdAt: string;
};
async function preparePhoto(file: File) {
  if (file.size > 20 * 1024 * 1024)
    throw new Error("Choose a photo smaller than 20 MB.");
  const image = new Image(),
    url = URL.createObjectURL(file);
  try {
    image.src = url;
    await image.decode();
    if (
      !image.naturalWidth ||
      image.naturalWidth * image.naturalHeight > 50_000_000
    )
      throw new Error("Choose a smaller photo.");
    const ratio = Math.min(
        1,
        1200 / image.naturalWidth,
        1600 / image.naturalHeight,
      ),
      canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Photo processing is unavailable.");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.82).split(",")[1];
  } catch (e) {
    throw new Error(
      e instanceof Error && e.message.includes("smaller")
        ? e.message
        : "This photo could not be opened. Choose a JPEG, PNG or WebP image.",
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}
export default function BodyProgress({
  state,
  ownerId,
  onMetrics,
  onUnit,
  onClose,
}: {
  state: AppState;
  ownerId: string;
  onMetrics: (fn: (s: AppState) => BodyMetric[]) => void;
  onUnit: (unit: "cm" | "in") => void;
  onClose: () => void;
}) {
  const measurementId = useId();
  const [tab, setTab] = useState<"measurements" | "photos">("measurements"),
    [metric, setMetric] = useState<BodyMetric["metric"]>("Waist"),
    [value, setValue] = useState<number | null>(null),
    [date, setDate] = useState(localDate()),
    [note, setNote] = useState(""),
    [error, setError] = useState(""),
    [photos, setPhotos] = useState<Photo[]>([]),
    [photoDate, setPhotoDate] = useState(localDate()),
    [view, setView] = useState("Front"),
    [photoNote, setPhotoNote] = useState(""),
    [busy, setBusy] = useState(false),
    [photoLoading, setPhotoLoading] = useState(false),
    [selected, setSelected] = useState<string[]>([]),
    [removePhoto, setRemovePhoto] = useState<string | null>(null),
    [deletedMetric, setDeletedMetric] = useState<BodyMetric | null>(null);
  const file = useRef<HTMLInputElement>(null),
    unit = state.settings.lengthUnit ?? "cm";
  const rows = (state.bodyMetrics ?? [])
      .filter((m) => m.metric === metric)
      .sort((a, b) => a.date.localeCompare(b.date)),
    trend = rows.slice(-20);
  async function loadPhotos() {
    setPhotoLoading(true);
    try {
      const r = await fetch("/api/photos", { cache: "no-store" }),
        data = await r.json();
      if (!r.ok) throw new Error(data.error ?? "Unable to load photos.");
      setPhotos(data.photos);
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Connect to your server to view photos.",
      );
    } finally {
      setPhotoLoading(false);
    }
  }
  useEffect(() => {
    if (tab === "photos") void loadPhotos();
  }, [tab]);
  async function upload(file: File) {
    setBusy(true);
    setError("");
    try {
      if (!photoDate || photoDate > localDate() || photoDate < "2000-01-01")
        throw new Error("Choose a valid photo date.");
      const image = await preparePhoto(file),
        r = await fetch("/api/photos", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            date: photoDate,
            ownerId,
            timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            view,
            note: photoNote,
            image,
          }),
        }),
        data = await r.json();
      if (!r.ok) throw new Error(data.error ?? "Unable to upload photo.");
      setPhotoNote("");
      await loadPhotos();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Connect to your server to upload a photo.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title="Body progress" onClose={onClose} wide>
      {deletedMetric &&
        !state.bodyMetrics?.some((entry) => entry.id === deletedMetric.id) &&
        (state.bodyMetrics?.length ?? 0) < 5000 && (
          <EntryUndo
            message="Measurement deleted."
            onDismiss={() => setDeletedMetric(null)}
            onUndo={() => {
              onMetrics((current) =>
                restoreDeletedEntry(
                  current.bodyMetrics ?? [],
                  deletedMetric,
                  (entry) => entry.id,
                ),
              );
              setDeletedMetric(null);
            }}
          />
        )}
      <div className="tool-tabs" role="group" aria-label="Body progress view">
        <button
          aria-pressed={tab === "measurements"}
          onClick={() => {
            setError("");
            setTab("measurements");
          }}
        >
          <Ruler size={16} />
          Measurements
        </button>
        <button
          aria-pressed={tab === "photos"}
          onClick={() => {
            setError("");
            setTab("photos");
          }}
        >
          <Camera size={16} />
          Photos
        </button>
      </div>
      {tab === "measurements" ? (
        <>
          <div className="body-metric-controls">
            <label>
              Measurement
              <select
                aria-label="Measurement type"
                value={metric}
                onChange={(e) => {
                  setMetric(e.target.value as BodyMetric["metric"]);
                  setValue(null);
                }}
              >
                {bodyMetricNames.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>
          </div>
          <form
            className="body-metric-form"
            onSubmit={(e) => {
              e.preventDefault();
              try {
                if ((state.bodyMetrics?.length ?? 0) >= 5000)
                  throw new Error(
                    "Your measurement history is full. Remove an older entry before adding another.",
                  );
                if (value === null) throw new Error("Enter a measurement.");
                if (date > localDate() || date < "2000-01-01")
                  throw new Error("Choose a date from 2000 through today.");
                const entry = bodyMetricSchema.parse({
                  id: uid(),
                  metric,
                  value,
                  date,
                  note,
                });
                onMetrics((s) => [...(s.bodyMetrics ?? []), entry]);
                setValue(null);
                setNote("");
                setError("");
              } catch (e) {
                setError((e as Error).message);
              }
            }}
          >
            <div className="form-grid">
              <div className="body-measurement-field">
                <label htmlFor={measurementId}>{metric}</label>
                <div className="body-measurement-value">
                  <NumberField
                    id={measurementId}
                    key={unit}
                    aria-label="Measurement value"
                    value={value === null ? null : toLengthDisplay(value, unit)}
                    required
                    min={toLengthDisplay(1, unit)}
                    max={toLengthDisplay(400, unit)}
                    step="any"
                    inputMode="decimal"
                    onValueChange={(v) =>
                      setValue(v === null ? null : toCm(v, unit))
                    }
                  />
                  <select
                    aria-label="Measurement length unit"
                    value={unit}
                    onChange={(event) =>
                      onUnit(event.target.value as "cm" | "in")
                    }
                  >
                    <option value="cm">cm</option>
                    <option value="in">in</option>
                  </select>
                </div>
              </div>
              <label>
                Date
                <input
                  aria-label="Measurement date"
                  type="date"
                  value={date}
                  required
                  min="2000-01-01"
                  max={localDate()}
                  onChange={(e) => setDate(e.target.value)}
                />
              </label>
            </div>
            <details className="measurement-note">
              <summary>Optional note</summary>
              <label>
                Note
                <input
                  aria-label="Measurement note"
                  value={note}
                  maxLength={3000}
                  placeholder="Optional · measurement conditions"
                  onChange={(e) => setNote(e.target.value)}
                />
              </label>
            </details>
            <button className="btn primary">
              <Plus size={16} />
              Log measurement
            </button>
          </form>
          {!!trend.length && (
            <section className="body-metric-chart">
              <h3>{metric}, over time</h3>
              <Chart
                values={trend.map((m) => toLengthDisplay(m.value, unit))}
                labels={trend.map((m) => m.date)}
                color="#d57742"
                unit={unit}
              />
            </section>
          )}
          <div className="body-metric-list">
            {[...rows].reverse().map((m) => (
              <article key={m.id}>
                <div>
                  <strong>
                    {num(toLengthDisplay(m.value, unit), 2)} {unit}
                  </strong>
                  <small>
                    {m.date}
                    {m.note ? ` · ${m.note}` : ""}
                  </small>
                </div>
                <button
                  className="icon-btn"
                  aria-label={`Delete measurement ${m.date}`}
                  onClick={() => {
                    setDeletedMetric(m);
                    onMetrics((current) =>
                      (current.bodyMetrics ?? []).filter(
                        (entry) => entry.id !== m.id,
                      ),
                    );
                  }}
                >
                  <Trash2 size={16} />
                </button>
              </article>
            ))}
          </div>
          {!rows.length && (
            <p className="instruction-text">
              Log your first {metric.toLowerCase()} measurement to start a
              trend. Use the same measurement method each time.
            </p>
          )}
        </>
      ) : (
        <>
          <p className="photo-privacy">
            <Camera size={18} />
            Private server storage · metadata removed · excluded from workout
            shares.
          </p>
          <div className="photo-upload-fields form-grid">
            <label>
              Photo date
              <input
                aria-label="Photo date"
                type="date"
                min="2000-01-01"
                max={localDate()}
                value={photoDate}
                onChange={(e) => setPhotoDate(e.target.value)}
              />
            </label>
            <label>
              View
              <select
                aria-label="Photo view"
                value={view}
                onChange={(e) => setView(e.target.value)}
              >
                {["Front", "Side", "Back", "Other"].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
          </div>
          <label className="photo-note-field">
            Photo note
            <input
              aria-label="Photo note"
              value={photoNote}
              maxLength={500}
              placeholder="Optional"
              onChange={(e) => setPhotoNote(e.target.value)}
            />
          </label>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/heic,image/avif"
            hidden
            aria-label="Progress photo file"
            ref={file}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void upload(f);
            }}
          />
          <div className="tool-actions">
            <button
              className="btn primary"
              disabled={busy}
              onClick={() => file.current?.click()}
            >
              <Plus size={16} />
              {busy ? "Saving photo…" : "Add progress photo"}
            </button>
            <button
              className="text-btn"
              disabled={photoLoading}
              onClick={() => {
                setError("");
                void loadPhotos();
              }}
            >
              Refresh photos
            </button>
          </div>
          <p className="fineprint">
            Photos need a connection. Account JSON backups exclude image files;
            download photos individually or use the full database backup.{" "}
            {photos.length}/100 photos.
          </p>
          {selected.length === 2 && (
            <section className="photo-comparison">
              <h3>Side-by-side comparison</h3>
              <div>
                {selected.map((id) => {
                  const photo = photos.find((p) => p.id === id)!;
                  return (
                    <figure key={id}>
                      <img
                        src={`/api/photos/${id}`}
                        alt={`${photo.view} progress on ${photo.date}`}
                      />
                      <figcaption>
                        {photo.date} · {photo.view}
                      </figcaption>
                    </figure>
                  );
                })}
              </div>
              <button className="text-btn" onClick={() => setSelected([])}>
                Clear comparison
              </button>
            </section>
          )}
          {photoLoading && <p role="status">Loading photos…</p>}
          <div className="photo-grid">
            {photos.map((p) => (
              <article key={p.id}>
                <button
                  className={
                    "photo-select " +
                    (selected.includes(p.id) ? "selected" : "")
                  }
                  aria-pressed={selected.includes(p.id)}
                  aria-label={`Compare ${p.view} photo ${p.date}`}
                  onClick={() =>
                    setSelected(
                      selected.includes(p.id)
                        ? selected.filter((id) => id !== p.id)
                        : selected.length < 2
                          ? [...selected, p.id]
                          : [selected[1], p.id],
                    )
                  }
                >
                  <img
                    src={`/api/photos/${p.id}`}
                    alt={`${p.view} progress on ${p.date}`}
                    loading="lazy"
                  />
                </button>
                <strong>
                  {p.date} · {p.view}
                </strong>
                {p.note && <p>{p.note}</p>}
                <div className="tool-actions">
                  <a
                    className="btn secondary"
                    href={`/api/photos/${p.id}`}
                    download={`replog-progress-${p.date}.jpg`}
                  >
                    <Download size={14} />
                    Download
                  </a>
                  <button
                    className="icon-btn"
                    aria-label={`Delete photo ${p.date}`}
                    onClick={() => setRemovePhoto(p.id)}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </article>
            ))}
          </div>
          {!photoLoading && !photos.length && !error && (
            <p className="instruction-text">
              Add a photo, then select two to compare progress over time.
            </p>
          )}
        </>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {removePhoto && (
        <Modal
          title="Delete this progress photo?"
          subtitle="Download it first if you want to keep a copy. Photo deletion cannot be undone."
          onClose={() => setRemovePhoto(null)}
        >
          <div className="modal-actions">
            <button
              className="btn secondary"
              onClick={() => setRemovePhoto(null)}
            >
              Keep photo
            </button>
            <button
              className="btn danger"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  const r = await fetch(`/api/photos/${removePhoto}`, {
                    method: "DELETE",
                  });
                  if (!r.ok) throw new Error("Unable to delete photo.");
                  setSelected(selected.filter((id) => id !== removePhoto));
                  setRemovePhoto(null);
                  await loadPhotos();
                } catch (e) {
                  setError((e as Error).message);
                  setRemovePhoto(null);
                } finally {
                  setBusy(false);
                }
              }}
            >
              Delete photo
            </button>
          </div>
        </Modal>
      )}
    </Modal>
  );
}
