/**
 * A divider between two items of a row that may wrap.
 *
 * Public API:
 * - WrapSeparator()
 *
 * Callers:
 * - src/components/ToolbarFillerSettings.tsx
 * - src/components/ToolbarPresetSettings.tsx
 */
import { useLayoutEffect, useRef } from "react";

// Callers:
// - src/components/ToolbarFillerSettings.tsx
// - src/components/ToolbarPresetSettings.tsx
export function WrapSeparator({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  // A wrap can leave the divider ending one line or starting the next, where it separates nothing.
  const update = () => {
    const separator = ref.current;
    if (!separator) return;
    const { top, bottom } = separator.getBoundingClientRect();
    const before = separator.previousElementSibling?.getBoundingClientRect();
    const after = separator.nextElementSibling?.getBoundingClientRect();
    separator.style.visibility = before && after && before.bottom > top && after.top < bottom ? "" : "hidden";
  };
  useLayoutEffect(update);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(update);
    observer.observe(ref.current!.parentElement!);
    return () => observer.disconnect();
  }, []);
  return <span ref={ref} aria-hidden="true" className={`vertical-separator ${className}`} />;
}
