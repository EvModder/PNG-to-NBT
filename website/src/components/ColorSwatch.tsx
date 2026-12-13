/**
 * The color cell of a color row: a swatch banded by shade, its pointer tooltip and click-to-copy.
 *
 * Public API:
 * - ColorSwatch()
 * - TransparentSwatch()
 *
 * Callers:
 * - src/components/PanelColorBlockTable.tsx
 * - src/components/PanelCustomColors.tsx
 */
import { useState, type CSSProperties, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import { PackedBlockIcon } from "@/components/PackedBlockIcon";
import { Shade } from "@/data/mapColors";
import { messages } from "@/lib/messages";

const DEFAULT_SWATCH_SHADES: readonly Shade[] = [Shade.Dark, Shade.Flat, Shade.Light];
const TOOLTIP_OFFSET_PX = 12;

type Rgb = [number, number, number];

// A label that follows the pointer, drawn on the page itself so that a dimmed row does not dim it.
function usePointerTooltip() {
  const [tooltip, setTooltip] = useState<{ text: string; accentText?: string; x: number; y: number } | null>(null);
  return {
    show: (event: MouseEvent, text: string, accentText?: string) =>
      setTooltip({ text, accentText, x: event.clientX + TOOLTIP_OFFSET_PX, y: event.clientY + TOOLTIP_OFFSET_PX }),
    hide: () => setTooltip(null),
    element: tooltip && createPortal(
      <div
        className="fixed z-50 pointer-events-none px-1.5 py-1 rounded border border-border bg-popover text-popover-foreground text-[10px] font-mono whitespace-nowrap"
        style={{ left: tooltip.x, top: tooltip.y }}
      >
        <span>{tooltip.text}</span>
        {tooltip.accentText && <span className="text-primary">{tooltip.accentText}</span>}
      </div>,
      document.body,
    ),
  };
}

function getBandedStyle(colors: readonly Rgb[]): CSSProperties {
  if (colors.length === 1) return { backgroundColor: `rgb(${colors[0]})` };
  const stops = colors.flatMap((color, index) => [
    `rgb(${color}) ${(index * 100) / colors.length}%`,
    `rgb(${color}) ${((index + 1) * 100) / colors.length}%`,
  ]);
  return { backgroundImage: `linear-gradient(to bottom, ${stops.join(", ")})` };
}

type ColorSwatchProps = {
  // The shades the image uses become the bands, dark to light; with none, the three buildable shades do.
  usedShades?: ReadonlySet<Shade>;
  rgbForShade: (shade: Shade) => Rgb;
  // Blocks needed per shade, when there are counts to show.
  shadeCounts?: ReadonlyMap<Shade, number>;
  formatRequiredCount: (count: number) => string | number;
  onCopy: (r: number, g: number, b: number, position: { x: number; y: number }) => void;
  title?: string;
};

// Callers:
// - src/components/PanelColorBlockTable.tsx
// - src/components/PanelCustomColors.tsx
export function ColorSwatch({ usedShades, rgbForShade, shadeCounts, formatRequiredCount, onCopy, title }: ColorSwatchProps) {
  const tooltip = usePointerTooltip();
  const shades = usedShades?.size ? [...usedShades].sort((a, b) => a - b) : DEFAULT_SWATCH_SHADES;

  // A click from the keyboard carries no pointer position: it stands for the middle of the swatch.
  const getPointer = (event: MouseEvent<HTMLElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const fromKeyboard = event.type === "click" && event.detail === 0;
    const x = fromKeyboard ? rect.left + rect.width / 2 : event.clientX;
    const y = fromKeyboard ? rect.top + rect.height / 2 : event.clientY;
    const band = Math.floor(((y - rect.top) * shades.length) / rect.height);
    return { x, y, shade: shades[Math.min(shades.length - 1, Math.max(0, band))] };
  };
  const describe = (shade: Shade) =>
    messages.swatches.shadeTooltip(`#${rgbForShade(shade).map(channel => channel.toString(16).padStart(2, "0")).join("")}`, shade);
  const showTooltip = (event: MouseEvent<HTMLElement>) => {
    const { shade } = getPointer(event);
    const count = shadeCounts?.get(shade) ?? 0;
    tooltip.show(event, describe(shade), count > 0 ? ` | R: ${formatRequiredCount(count)}` : undefined);
  };
  const copy = (event: MouseEvent<HTMLElement>) => {
    event.preventDefault();
    const { x, y, shade } = getPointer(event);
    onCopy(...rgbForShade(shade), { x, y });
  };

  return (
    <>
      <button
        type="button"
        className="w-5 h-5 rounded border border-border cursor-pointer hover:ring-1 hover:ring-primary/50 transition-shadow"
        style={getBandedStyle(shades.map(rgbForShade))}
        onMouseEnter={showTooltip}
        onMouseMove={showTooltip}
        onMouseLeave={tooltip.hide}
        onClick={copy}
        onContextMenu={copy}
        title={title}
        aria-label={describe(shades[Math.floor(shades.length / 2)])}
      />
      {tooltip.element}
    </>
  );
}

// Callers:
// - src/components/PanelColorBlockTable.tsx
export function TransparentSwatch() {
  const tooltip = usePointerTooltip();
  const showTooltip = (event: MouseEvent) => tooltip.show(event, messages.swatches.transparent);
  return (
    <>
      <div
        className="w-5 h-5 rounded border border-border transition-shadow"
        onMouseEnter={showTooltip}
        onMouseMove={showTooltip}
        onMouseLeave={tooltip.hide}
      >
        <PackedBlockIcon atlasKey="world_border" atlasName="primary" alt={messages.swatches.transparent} className="w-full h-full" />
      </div>
      {tooltip.element}
    </>
  );
}
