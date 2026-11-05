/**
 * Public API:
 * - PreviewMapHash (default)
 *
 * Callers:
 * - src/components/PanelImagePreview.tsx
 */
import { memo } from "react";
import { messages } from "@/lib/messages";
import type { ColorGrid } from "@/types/color";
import { MAP_SIZE } from "@/utils/color";
import { md5 } from "@/utils/md5";

function getLockedMapHash(grid: ColorGrid): string | null {
  const bytes = new Uint8Array(MAP_SIZE * MAP_SIZE);
  for (let x = 0; x < MAP_SIZE; ++x) for (let z = 0; z < MAP_SIZE; ++z) {
    const { id, shade, isCustom } = grid[x][z];
    if (isCustom) return null; // No vanilla map byte for a custom palette entry.
    bytes[z * MAP_SIZE + x] = id === 0 ? 0 : id * 4 + shade;
  }
  // EvMod's /maphashcode: Java nameUUIDFromBytes,
  // then mark a locked map in the least significant bit of the UUID's most significant long.
  const hash = md5(bytes);
  hash[6] = (hash[6] & 0x0f) | 0x30;
  hash[7] |= 1;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  const hex = Array.from(hash, byte => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

const hashes = new WeakMap<ColorGrid, string | null>();

// A selection's unique hashes, in tile order; null if a tile has no vanilla map bytes.
function getUniqueMapHashes(grids: readonly ColorGrid[]): string[] | null {
  const unique = new Set<string>();
  for (const grid of grids) {
    if (!hashes.has(grid)) hashes.set(grid, getLockedMapHash(grid));
    const hash = hashes.get(grid);
    if (!hash) return null;
    unique.add(hash);
  }
  return [...unique];
}

export default memo(function PreviewMapHash({ grids, onCopy, className }: {
  grids: readonly ColorGrid[];
  onCopy: (hash: string, position: { x: number; y: number }) => void;
  className: string;
}) {
  const unique = getUniqueMapHashes(grids);
  if (!unique) return null;
  // Several hashes show as a count; all are copied one per line, like EvMod's MapHasher.
  const shown = unique.length === 1 ? unique[0] : `[...${unique.length}]`;
  return (
    <div className={`${className} text-muted-foreground`}>
      {/* TODO: Link to EvMod's map database when hash lookup is public, to flag previously built maps. */}
      <span>
        <a href="https://evmodder.net/EvMod/MapHasher/" target="_blank" rel="noopener noreferrer" className="hover:text-foreground focus-visible:text-foreground">
          {messages.preview.mapArtHashLabel}
        </a>:
      </span>
      <button type="button" title={messages.common.clickToCopy} aria-label={`${messages.common.clickToCopy}: ${shown}`}
        className="select-all hover:underline"
        onClick={event => {
          const { left, bottom } = event.currentTarget.getBoundingClientRect();
          onCopy(unique.join("\n"), event.detail ? { x: event.clientX, y: event.clientY } : { x: left, y: bottom });
        }}>
        {shown}
      </button>
    </div>
  );
});
