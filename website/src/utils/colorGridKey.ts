/**
 * Public API:
 * - getColorGridCacheKey()
 *
 * Callers:
 * - src/Index.tsx
 * - src/lib/colorGridParsingCore.ts
 */
import type { ColorGrid } from "@/types/color";
import { MAP_SIZE, TRANSPARENT_COLOR } from "@/utils/color";
import { createHashState, getHashId, mixUint32 } from "@/utils/hash";

// Callers:
// - src/Index.tsx
// - src/lib/colorGridParsingCore.ts
export function getColorGridCacheKey(colorGrid: ColorGrid): string {
  const hashState = createHashState();
  for (let x = 0; x < MAP_SIZE; ++x) {
    for (let z = 0; z < MAP_SIZE; ++z) {
      const color = colorGrid[x][z];
      // One word per pixel, so that no two grids mix the same sequence.
      mixUint32(hashState, color === TRANSPARENT_COLOR ? 0 : ((color.id << 3) | (color.isCustom ? 4 : 0) | color.shade) + 1);
    }
  }
  return getHashId(hashState);
}
