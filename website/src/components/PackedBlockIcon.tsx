/**
 * Public API:
 * - PackedBlockIcon
 *
 * Callers:
 * - src/components/ColorSwatch.tsx
 * - src/components/PanelColorBlockTable.tsx
 * - src/components/PanelCustomColors.tsx
 * - src/components/PresetFallbackDialog.tsx
 */
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { messages } from "@/lib/messages";
import { getBlockIconAtlasEntry, renderBlockIconAtlasEntryToCanvas } from "@/lib/blockIconAtlas";
import type { BlockIconAtlasName } from "@/data/blockIconAtlases";

type PackedBlockIconProps = {
  atlasKey: string;
  atlasName: BlockIconAtlasName;
  alt: string;
  className?: string;
};

// Callers:
// - src/components/ColorSwatch.tsx
// - src/components/PanelColorBlockTable.tsx
// - src/components/PanelCustomColors.tsx
// - src/components/PresetFallbackDialog.tsx
export const PackedBlockIcon = memo(function PackedBlockIcon({
  atlasKey,
  atlasName,
  alt,
  className,
}: PackedBlockIconProps) {
  const atlasEntry = useMemo(
    () => getBlockIconAtlasEntry(atlasName, atlasKey),
    [atlasName, atlasKey],
  );
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [failedEntry, setFailedEntry] = useState<typeof atlasEntry>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!atlasEntry || !canvas) return;

    canvas.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
    const abortController = new AbortController();

    renderBlockIconAtlasEntryToCanvas(canvas, atlasEntry, abortController.signal).catch(() => {
      if (!abortController.signal.aborted) setFailedEntry(atlasEntry);
    });

    return () => {
      abortController.abort();
    };
  }, [atlasEntry]);

  if (!atlasEntry || atlasEntry === failedEntry) {
    return (
      <span
        className={`inline-flex items-center justify-center text-[9px] text-muted-foreground ${className ?? ""}`}
        role="img"
        aria-label={alt}
      >
        {messages.common.missingTextureSymbol}
      </span>
    );
  }

  return (
    <canvas
      ref={canvasRef}
      width={atlasEntry.cellSize}
      height={atlasEntry.cellSize}
      className={`block ${className ?? ""}`}
      role="img"
      aria-label={alt}
      style={{ imageRendering: "pixelated" }}
    />
  );
});
