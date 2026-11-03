"use client";
import { Check, Moon, Plus } from "lucide-react";
import type { AppState } from "@/lib/model";
import { FIVE_DAY_SPLIT } from "@/lib/flexible-routines";
import { Modal } from "./ui";
export default function SplitSetup({
  state,
  onApply,
  onClose,
}: {
  state: AppState;
  onApply: () => void;
  onClose: () => void;
}) {
  const missing = FIVE_DAY_SPLIT.filter(
    (spec) =>
      !state.routines.some(
        (r) => r.name.trim().toLowerCase() === spec.name.toLowerCase(),
      ),
  );
  const full = state.routines.length + missing.length > 100;
  return (
    <Modal
      title="Your five-day split"
      subtitle="Push · Pull · Legs · Upper · Lower"
      onClose={onClose}
    >
      <p className="instruction-text">
        Keep Monday and Thursday for rest. You can change any day in Edit weekly
        plan.
      </p>
      <div className="split-week">
        {[0, 1, 2, 3, 4, 5, 6].map((day) => {
          const spec = FIVE_DAY_SPLIT.find((x) => x.day === day);
          return (
            <div key={day} className={spec ? "" : "split-rest"}>
              <span>
                {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][day]}
              </span>
              <strong>{spec?.name ?? "Rest"}</strong>
              {spec ? <Check size={16} /> : <Moon size={16} />}
            </div>
          );
        })}
      </div>
      <div className="split-explanation">
        <Plus size={18} />
        <p>
          New routines start empty. Add your own exercises before a workout or
          choose them as you train. You can swap them each week.
        </p>
      </div>
      <p className="fineprint">
        Existing routines with these names keep their exercises. Your other
        routines stay in the library; their repeating days are cleared. Saved
        workouts and your current session stay intact.
      </p>
      {full && (
        <p className="form-error" role="alert">
          Your routine library is full. Remove an unused routine before adding
          this split.
        </p>
      )}
      <div className="modal-actions">
        <button className="btn secondary" onClick={onClose}>
          Cancel
        </button>
        <button className="btn primary" disabled={full} onClick={onApply}>
          <Check size={17} />
          Use this split
        </button>
      </div>
    </Modal>
  );
}
