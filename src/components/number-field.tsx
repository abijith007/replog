"use client";
import { useEffect, useRef, useState, type InputHTMLAttributes } from "react";

/** Preserve intermediate decimal input while editing, instead of reformatting each keystroke. */
export default function NumberField({
  value,
  onValueChange,
  decimals = 2,
  onCommit,
  ...props
}: Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "value" | "onChange" | "type"
> & {
  value: number | null;
  onValueChange: (value: number | null) => void;
  decimals?: number;
  onCommit?: (changed: boolean, valid: boolean) => void;
}) {
  const format = (value: number | null) =>
    value === null ? "" : String(Number(value.toFixed(decimals)));
  const [text, setText] = useState(() => format(value));
  const edited = useRef(false);
  const emitted = useRef(value),
    focused = useRef(false);
  useEffect(() => {
    if (
      !focused.current ||
      (value === null || emitted.current === null
        ? value !== emitted.current
        : Math.abs(value - emitted.current) > 1e-8)
    ) {
      setText(value === null ? "" : String(Number(value.toFixed(decimals))));
    }
    emitted.current = value;
  }, [value, decimals]);
  return (
    <input
      {...props}
      type="number"
      value={text}
      onFocus={(event) => {
        focused.current = true;
        edited.current = false;
        props.onFocus?.(event);
      }}
      onInput={(event) => {
        edited.current = true;
        props.onInput?.(event);
      }}
      onChange={(event) => {
        edited.current = true;
        const raw = event.target.value;
        setText(raw);
        if (raw === "") {
          emitted.current = null;
          onValueChange(null);
          return;
        }
        const number = Number(raw);
        if (Number.isFinite(number) && event.target.validity.valid) {
          emitted.current = number;
          onValueChange(number);
        }
      }}
      onBlur={(event) => {
        focused.current = false;
        if (event.target.validity.valid) {
          setText(format(emitted.current));
        }
        onCommit?.(
          edited.current,
          event.target.validity.valid && event.target.value !== "",
        );
        props.onBlur?.(event);
      }}
    />
  );
}
