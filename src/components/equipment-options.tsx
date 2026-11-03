"use client";
import { equipmentTypes, type Exercise } from "@/lib/model";
export default function EquipmentOptions({
  value,
  onChange,
}: {
  value: Exercise["equipment"][] | undefined;
  onChange: (value: Exercise["equipment"][]) => void;
}) {
  const selected = value ?? [...equipmentTypes];
  return (
    <fieldset className="equipment-options">
      <legend>Equipment at my gym</legend>
      <p>
        Suggestions and substitutions use these choices. Existing exercises stay
        in your workout.
      </p>
      <div>
        {equipmentTypes.map((type) => (
          <label key={type}>
            <input
              type="checkbox"
              checked={selected.includes(type)}
              onChange={() =>
                onChange(
                  selected.includes(type)
                    ? selected.filter((x) => x !== type)
                    : [...selected, type],
                )
              }
            />
            <span>{type}</span>
          </label>
        ))}
      </div>
      {!selected.length && <p>Select at least one type to see suggestions.</p>}
    </fieldset>
  );
}
