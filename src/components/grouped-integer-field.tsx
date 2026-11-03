"use client";
import { useLayoutEffect, useRef, type InputHTMLAttributes } from "react";

const format = (value: number | null) =>
  value === null
    ? ""
    : value.toLocaleString("en-US", { maximumFractionDigits: 0 });

/** Group whole-number counts while keeping the stored value numeric. */
export default function GroupedIntegerField({
  value,
  onValueChange,
  min,
  max,
  ...props
}: Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "value" | "onChange" | "type" | "min" | "max" | "step"
> & {
  value: number | null;
  onValueChange: (value: number | null) => void;
  min: number;
  max: number;
}) {
  const input = useRef<HTMLInputElement>(null);
  const caret = useRef<number | null>(null);
  useLayoutEffect(() => {
    const element = input.current;
    if (!element) return;
    element.setCustomValidity(
      value !== null && (value < min || value > max)
        ? `Enter a number between ${format(min)} and ${format(max)}.`
        : "",
    );
    if (caret.current !== null) {
      element.setSelectionRange(caret.current, caret.current);
      caret.current = null;
    }
  });
  return (
    <input
      {...props}
      ref={input}
      type="text"
      inputMode="numeric"
      value={format(value)}
      onChange={(event) => {
        const element = event.target;
        const raw = element.value;
        if (!/^[\d,\s]*$/.test(raw)) return;
        const digits = raw.replace(/\D/g, "");
        const number = digits === "" ? null : Number(digits);
        if (number !== null && !Number.isSafeInteger(number)) return;
        const digitsBefore = raw
          .slice(0, element.selectionStart ?? raw.length)
          .replace(/\D/g, "").length;
        const formatted = format(number);
        let position = 0;
        let count = 0;
        while (position < formatted.length && count < digitsBefore) {
          if (/\d/.test(formatted[position])) count++;
          position++;
        }
        element.value = formatted;
        element.setSelectionRange(position, position);
        caret.current = position;
        onValueChange(number);
      }}
    />
  );
}
