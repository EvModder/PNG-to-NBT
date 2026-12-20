/**
 * A whole-number input that holds what is typed as a draft, so a half-typed value is never clamped or applied.
 *
 * Public API:
 * - NumberField()
 *
 * Callers:
 * - src/components/PanelImagePreview.tsx
 * - src/components/SecretsSettingsDialog.tsx
 * - src/components/ToolbarBuildSettings.tsx
 */
import { useEffect, useEffectEvent, useRef, useState, type InputHTMLAttributes } from "react";

type NumberFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "onChange" | "onBlur" | "min" | "max"> & {
  value: number;
  onCommit: (value: number) => void;
  min?: number;
  max?: number;
};

// Callers:
// - src/components/PanelImagePreview.tsx
// - src/components/SecretsSettingsDialog.tsx
// - src/components/ToolbarBuildSettings.tsx
export function NumberField({ value, onCommit, min, max, className = "", ...inputProps }: NumberFieldProps) {
  // Null unless editing, so the field always falls back to the committed value.
  const [draft, setDraft] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // The browser's own change event fires on Enter, on blur and for each spinner or arrow-key step, not per keystroke.
  const commit = useEffectEvent(() => {
    const parsed = Number.parseInt(inputRef.current!.value, 10);
    if (Number.isFinite(parsed)) onCommit(Math.max(min ?? -Infinity, Math.min(max ?? Infinity, parsed)));
    setDraft(null);
  });
  useEffect(() => {
    const input = inputRef.current!;
    input.addEventListener("change", commit);
    return () => input.removeEventListener("change", commit);
  }, []);

  return (
    <input
      {...inputProps}
      ref={inputRef}
      type="number"
      className={`rounded border border-border bg-input pr-0 text-xs text-foreground scheme-light dark:scheme-dark disabled:cursor-not-allowed ${className}`}
      min={min}
      max={max}
      value={draft ?? value}
      onChange={event => setDraft(event.target.value)}
      onBlur={() => setDraft(null)}
    />
  );
}
