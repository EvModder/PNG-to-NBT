/**
 * Public API:
 * - WaterDrops
 * - ColorFrequencyMap
 * - ColorGridStats
 * - FlatModeBehavior
 * - PixelParity
 * - getPixelParity()
 * - requiresTwoLayerLateShading()
 * - hasStepMixOpportunity()
 * - computeColorGridStats()
 * - collectShadeCountsByColorRefKey()
 * - summarizeVoidShadows()
 * - canUseSuppressDirection()
 * - getBelowPlatformWaterBlockedDirections()
 * - deriveImageStats()
 * - aggregateDerivedImageStats()
 * - analyzeFlatModeBehavior()
 *
 * Callers:
 * - src/Index.tsx
 * - src/api/generateTile.ts
 * - src/lib/colorGridParsing.ts
 * - src/lib/colorGridParsingCore.ts
 * - src/lib/generationPolicy.ts
 * - src/lib/shapeBlocks.ts
 * - src/lib/shapeBlocksStaircase.ts
 * - src/lib/shapeBlocksSuppress.ts
 * - src/lib/shapeGeneration.ts
 * - src/lib/suppressLoadMarkers.ts
 * - src/lib/suppressSteps.ts
 * - src/lib/tileGeometry.ts
 * - src/lib/tileGeometryJoined.ts
 * - src/lib/tileGeometryWorkerClient.ts
 * - src/lib/tileGeometryWorkerTypes.ts
 * - src/lib/tileParsingWorkerTypes.ts
 */
import { TRANSPARENCY_BASE_INDEX, WATER_BASE_INDEX } from "@/data/mapColors";
import { getColorRefKey, parseColorRefKey, type ColorRefKey } from "@/lib/colorRefs";
import { MAP_SIZE, isTransparentColor, isWaterColor } from "@/utils/color";
import { Shade, type ColorGrid, type ColorRef } from "@/types/color";
import { BuildMode, SuppressStepDirection } from "@/types/conversion";
import { isSuppressStepsBuildMode } from "@/utils/conversion";

// Callers:
// - src/lib/colorGridParsingCore.ts
// - src/lib/shapeBlocks.ts
// - src/lib/shapeBlocksStaircase.ts
// - src/lib/shapeBlocksSuppress.ts
// - src/lib/suppressLoadMarkers.ts
// - src/lib/suppressSteps.ts
export enum PixelParity {
  Recessive = "recessive",
  Dominant = "dominant",
}

// Callers:
// - src/lib/generationPolicy.ts
// - src/lib/shapeBlocks.ts
// - src/lib/shapeBlocksStaircase.ts
// - src/lib/shapeBlocksSuppress.ts
// - src/lib/shapeGeneration.ts
// - src/lib/tileGeometryWorkerTypes.ts
export type WaterDrops = readonly [dark: number, flat: number, light: number];

// Callers:
// - src/lib/colorGridParsingCore.ts
export type ColorFrequencyMap = Map<ColorRef, Map<Shade, number>>;

// Callers:
// - src/lib/colorGridParsing.ts
// - src/lib/colorGridParsingCore.ts
// - src/lib/tileParsingWorkerTypes.ts
export interface ColorGridStats {
  allSameShade?: Shade;
  colorFrequencyMap: ColorFrequencyMap;
  flatModeBehavior: FlatModeBehavior;
  voidShadowStats: {
    dominant: number;
    recessive: number;
    flatEligible: number;
    lightEligible: number;
  };
}

type VoidShadowSummary = {
  hasAnyVoidShadow: boolean;
  northToSouthSelectable: boolean;
  southToNorthSelectable: boolean;
};

// Callers:
// - src/Index.tsx
// - src/api/generateTile.ts
// - src/lib/colorGridParsingCore.ts
// - src/lib/generationPolicy.ts
// - src/lib/tileGeometry.ts
// - src/lib/tileGeometryJoined.ts
// - src/lib/tileGeometryWorkerClient.ts
// - src/lib/tileGeometryWorkerTypes.ts
export enum FlatModeBehavior {
  None = "none",
  Plain = "plain",
  ToggleableBuildAtWorldMinY = "toggleable_build_at_world_min_y",
}

// Callers:
// - src/lib/colorGridParsingCore.ts
// - src/lib/shapeBlocks.ts
// - src/lib/shapeBlocksStaircase.ts
// - src/lib/shapeBlocksSuppress.ts
// - src/lib/suppressLoadMarkers.ts
// - src/lib/suppressSteps.ts
export function getPixelParity(x: number, z: number): PixelParity {
  return ((x + z) & 1) === 0 ? PixelParity.Recessive : PixelParity.Dominant;
}

// Callers:
// - src/Index.tsx
// - src/api/generateTile.ts
export function canUseSuppressDirection(
  buildMode: BuildMode,
  direction: SuppressStepDirection,
  voidShadowSummary: VoidShadowSummary,
  hasWater: boolean,
  centerOut: boolean,
): boolean {
  if (centerOut && isSuppressStepsBuildMode(buildMode) &&
    (voidShadowSummary.hasAnyVoidShadow || hasWater) &&
    (direction === SuppressStepDirection.NorthToSouth || direction === SuppressStepDirection.SouthToNorth)) return false;
  if (!isSuppressStepsBuildMode(buildMode)) return true;
  switch (direction) {
    case SuppressStepDirection.EastToWest:
    case SuppressStepDirection.WestToEast:
      return true;
    case SuppressStepDirection.NorthToSouth:
      return voidShadowSummary.northToSouthSelectable;
    case SuppressStepDirection.SouthToNorth:
      return voidShadowSummary.southToNorthSelectable;
  }
}

// Callers:
// - src/Index.tsx
// - src/api/generateTile.ts
export function getBelowPlatformWaterBlockedDirections(tiles: readonly { colorGrid: ColorGrid }[], waterDrops?: WaterDrops) {
  const blocked = new Set<SuppressStepDirection>();
  if (!waterDrops) return blocked;
  for (const { colorGrid } of tiles) {
    for (let x = 0; x < MAP_SIZE; ++x) {
      for (let z = 1; z < MAP_SIZE; ++z) {
        const color = colorGrid[x][z];
        const north = colorGrid[x][z - 1];
        if (isTransparentColor(color) || isWaterColor(color) || !isWaterColor(north)) continue;
        if (color.shade === Shade.Light || (color.shade === Shade.Flat && waterDrops[north.shade as Shade.Dark | Shade.Flat | Shade.Light] === 0)) continue;
        // A temporary shader over fixed, lowered water cannot update alongside that water pixel.
        blocked.add(getPixelParity(x, z - 1) === PixelParity.Dominant
          ? SuppressStepDirection.NorthToSouth : SuppressStepDirection.SouthToNorth);
        if (blocked.size === 2) return blocked;
      }
    }
  }
  return blocked;
}

// Callers:
// - src/Index.tsx
// - src/api/generateTile.ts
export function requiresTwoLayerLateShading(colorGrid: ColorGrid, waterDrops?: WaterDrops): boolean {
  for (let x = 0; x < MAP_SIZE; ++x) {
    for (let z = 1; z < MAP_SIZE; ++z) {
      const color = colorGrid[x][z];
      if (
        getPixelParity(x, z) !== PixelParity.Dominant ||
        isTransparentColor(color) ||
        isWaterColor(color) ||
        color.shade === Shade.Light
      ) continue;

      const north = colorGrid[x][z - 1];
      if (isTransparentColor(north)) return true;
      if (!waterDrops || !isWaterColor(north)) continue;
      const waterDrop = (waterDrops as readonly (number | undefined)[])[north.shade];
      if (waterDrop === undefined) throw new Error(`Unexpected water shade for drop lookup: ${north.shade}`);
      const fillerY = color.shade === Shade.Dark ? 1 : 0;
      if (-waterDrop !== fillerY) return true;
    }
  }
  return false;
}

// Callers:
// - src/Index.tsx
export function hasStepMixOpportunity(
  colorGrid: ColorGrid,
  options: { waterDrops?: WaterDrops; maxColorBlockLift?: number },
): boolean {
  const waterDrops = options.waterDrops;
  const maxColorBlockLift = options.maxColorBlockLift ?? 0;
  const belowPlatformWater = waterDrops !== undefined;
  for (let x = 0; x < MAP_SIZE; ++x) {
    for (let z = 1; z < MAP_SIZE; ++z) {
      const color = colorGrid[x][z];
      const north = colorGrid[x][z - 1];
      if (isTransparentColor(color) || isTransparentColor(north)) continue;
      if (isWaterColor(color)) {
        if (!belowPlatformWater) return true;
        continue;
      }
      if (!isWaterColor(north) && color.shade === Shade.Flat) return true;
      if (maxColorBlockLift > 0 && !isWaterColor(north) && color.shade === Shade.Dark
        && (maxColorBlockLift > 1 || north.shade !== Shade.Dark)) return true;
      if (!isWaterColor(north)) continue;
      if (belowPlatformWater) {
        const northWaterDrop = waterDrops[north.shade as Shade.Dark | Shade.Flat | Shade.Light];
        if (northWaterDrop === undefined) throw new Error(`Unexpected water shade for drop lookup: ${north.shade}`);
        if (color.shade === Shade.Flat && northWaterDrop === 0) return true;
        continue;
      }
      if (color.shade === Shade.Flat && north.shade === Shade.Light) return true;
      if (color.shade === Shade.Dark && north.shade !== Shade.Light) return true;
    }
  }
  return false;
}

function analyzeVoidShadows(colorGrid: ColorGrid) {
  const stats = { dominant: 0, recessive: 0, flatEligible: 0, lightEligible: 0 };

  for (let x = 0; x < MAP_SIZE; ++x) {
    for (let z = 0; z < MAP_SIZE; ++z) {
      const color = colorGrid[x][z];
      if (isTransparentColor(color)) continue;
      if (z === 0 || !isTransparentColor(colorGrid[x][z - 1])) continue;
      if (isWaterColor(color)) continue;
      if (color.shade === Shade.Light) {
        ++stats.lightEligible;
        continue;
      }
      if (color.shade === Shade.Flat) ++stats.flatEligible;
      if (getPixelParity(x, z - 1) === PixelParity.Recessive) ++stats.recessive;
      else ++stats.dominant;
    }
  }

  return stats;
}

function computeColorFrequencyMap(colorGrid: ColorGrid): ColorFrequencyMap {
  const colorFrequencyMap = new Map<ColorRef, Map<Shade, number>>();
  const baseKeys = new Map<number, ColorRef>();
  const customKeys = new Map<number, ColorRef>();

  for (let x = 0; x < MAP_SIZE; ++x) {
    for (let z = 0; z < MAP_SIZE; ++z) {
      const color = colorGrid[x][z];
      const keyMap = color.isCustom ? customKeys : baseKeys;
      let colorKey = keyMap.get(color.id);
      if (!colorKey) {
        colorKey = { id: color.id, isCustom: color.isCustom };
        keyMap.set(color.id, colorKey);
        colorFrequencyMap.set(colorKey, new Map<Shade, number>());
      }
      const shadeFrequencyMap = colorFrequencyMap.get(colorKey);
      if (!shadeFrequencyMap) throw new Error(`Missing shade frequency map for ${color.id}`);
      shadeFrequencyMap.set(color.shade, (shadeFrequencyMap.get(color.shade) ?? 0) + 1);
    }
  }

  return colorFrequencyMap;
}

function findAllSameShade(colorFrequencyMap: ColorFrequencyMap): Shade | undefined {
  let allSameShade: Shade | undefined;

  for (const [colorKey, shadeFrequencyMap] of colorFrequencyMap) {
    if (!colorKey.isCustom && colorKey.id === TRANSPARENCY_BASE_INDEX) continue;
    if (shadeFrequencyMap.size !== 1) return undefined;
    const shade = shadeFrequencyMap.keys().next().value;
    if (shade === undefined) continue;
    if (allSameShade === undefined) {
      allSameShade = shade;
      continue;
    }
    if (allSameShade !== shade) return undefined;
  }

  return allSameShade;
}

// Callers:
// - src/lib/tileGeometryJoined.ts
export function analyzeFlatModeBehavior(colorGrid: ColorGrid): FlatModeBehavior {
  let hasAnyFlatSouthOfTransparency = false;
  let hasAnyLightSouthOfTransparency = false;

  for (let x = 0; x < colorGrid.length; ++x) {
    for (let z = 0; z < colorGrid[x].length; ++z) {
      const color = colorGrid[x][z];
      if (isTransparentColor(color)) continue;
      if (isWaterColor(color)) {
        if (color.shade !== Shade.Light) return FlatModeBehavior.None;
        continue;
      }

      const northIsTransparent = z > 0 && isTransparentColor(colorGrid[x][z - 1]);
      if (!northIsTransparent) {
        if (color.shade !== Shade.Flat) return FlatModeBehavior.None;
        continue;
      }

      switch (color.shade) {
        case Shade.Flat:
          hasAnyFlatSouthOfTransparency = true;
          break;
        case Shade.Light:
          hasAnyLightSouthOfTransparency = true;
          break;
        default:
          return FlatModeBehavior.None;
      }

      if (hasAnyFlatSouthOfTransparency && hasAnyLightSouthOfTransparency) {
        return FlatModeBehavior.None;
      }
    }
  }

  if (hasAnyFlatSouthOfTransparency) return FlatModeBehavior.ToggleableBuildAtWorldMinY;
  return FlatModeBehavior.Plain;
}

// Callers:
// - src/Index.tsx
// - src/api/generateTile.ts
export function computeColorGridStats(colorGrid: ColorGrid): ColorGridStats {
  const colorFrequencyMap = computeColorFrequencyMap(colorGrid);
  return {
    allSameShade: findAllSameShade(colorFrequencyMap),
    colorFrequencyMap,
    flatModeBehavior: analyzeFlatModeBehavior(colorGrid),
    voidShadowStats: analyzeVoidShadows(colorGrid),
  };
}

// Callers:
// - src/Index.tsx
export function collectShadeCountsByColorRefKey(
  tileImageStats: readonly ColorGridStats[],
): Map<ColorRefKey, Map<Shade, number>> {
  const countsByColorKey = new Map<ColorRefKey, Map<Shade, number>>();
  for (const imageStats of tileImageStats) {
    for (const [colorKey, shadeFrequencyMap] of imageStats.colorFrequencyMap) {
      const stableKey = getColorRefKey(colorKey);
      let shadeCounts = countsByColorKey.get(stableKey);
      if (!shadeCounts) {
        shadeCounts = new Map<Shade, number>();
        countsByColorKey.set(stableKey, shadeCounts);
      }
      for (const [shade, count] of shadeFrequencyMap) {
        shadeCounts.set(shade, (shadeCounts.get(shade) ?? 0) + count);
      }
    }
  }
  return countsByColorKey;
}

// Callers:
// - src/Index.tsx
// - src/api/generateTile.ts
export function summarizeVoidShadows(tileImageStats: readonly ColorGridStats[]): VoidShadowSummary {
  let hasAnyVoidShadow = false;
  let northToSouthSelectable = true;
  let southToNorthSelectable = true;

  for (const { voidShadowStats } of tileImageStats) {
    if (voidShadowStats.dominant > 0) {
      hasAnyVoidShadow = true;
      northToSouthSelectable = false;
    }
    if (voidShadowStats.recessive > 0) {
      hasAnyVoidShadow = true;
      southToNorthSelectable = false;
    }
  }

  return { hasAnyVoidShadow, northToSouthSelectable, southToNorthSelectable };
}

type DerivedImageStats = {
  allSameShade?: Shade;
  flatModeBehavior: FlatModeBehavior;
  hasOnlyFlatLand: boolean;
  hasTransparency: boolean;
  paletteUsageInfo: {
    uniqueShadeCount: number;
  };
  usedShadesByColorKey: Map<ColorRefKey, Set<Shade>>;
};

function collectUsedShadesByColorKey(colorFrequencyMap: ColorFrequencyMap): Map<ColorRefKey, Set<Shade>> {
  const usedShadesByColorKey = new Map<ColorRefKey, Set<Shade>>();
  for (const [colorKey, shadeFrequencyMap] of colorFrequencyMap) {
    usedShadesByColorKey.set(getColorRefKey(colorKey), new Set(shadeFrequencyMap.keys()));
  }
  return usedShadesByColorKey;
}

function summarizeUsedShadesByColorKey(
  usedShadesByColorKey: ReadonlyMap<ColorRefKey, ReadonlySet<Shade>>,
): Pick<DerivedImageStats, "hasOnlyFlatLand" | "hasTransparency" | "paletteUsageInfo"> {
  let hasOnlyFlatLand = true;
  let hasTransparency = false;
  let uniqueShadeCount = 0;

  for (const [colorKey, shades] of usedShadesByColorKey) {
    const color = parseColorRefKey(colorKey);
    // Custom colors need flat shading too; only vanilla water/transparency are exempt.
    if (color.isCustom || (color.id !== WATER_BASE_INDEX && color.id !== TRANSPARENCY_BASE_INDEX)) {
      hasOnlyFlatLand &&= shades.size === 1 && shades.has(Shade.Flat);
    }
    if (color.isCustom) {
      uniqueShadeCount += shades.size;
      continue;
    }

    if (color.id === TRANSPARENCY_BASE_INDEX) {
      if (shades.has(Shade.Dark)) {
        hasTransparency = true;
      }
      continue;
    }

    uniqueShadeCount += shades.size;
  }

  return {
    hasOnlyFlatLand,
    hasTransparency,
    paletteUsageInfo: { uniqueShadeCount },
  };
}

// Callers:
// - src/Index.tsx
// - src/api/generateTile.ts
// - src/lib/generationPolicy.ts
export function deriveImageStats(imageStats: ColorGridStats): DerivedImageStats {
  const usedShadesByColorKey = collectUsedShadesByColorKey(imageStats.colorFrequencyMap);
  return {
    allSameShade: imageStats.allSameShade,
    flatModeBehavior: imageStats.flatModeBehavior,
    usedShadesByColorKey,
    ...summarizeUsedShadesByColorKey(usedShadesByColorKey),
  };
}

// Callers:
// - src/Index.tsx
export function aggregateDerivedImageStats(tileImageStats: readonly ColorGridStats[]): DerivedImageStats {
  const usedShadesByColorKey = new Map<ColorRefKey, Set<Shade>>();
  for (const imageStats of tileImageStats) {
    for (const [colorKey, shadeFrequencyMap] of imageStats.colorFrequencyMap) {
      const stableKey = getColorRefKey(colorKey);
      let shades = usedShadesByColorKey.get(stableKey);
      if (!shades) {
        shades = new Set<Shade>();
        usedShadesByColorKey.set(stableKey, shades);
      }
      for (const shade of shadeFrequencyMap.keys()) shades.add(shade);
    }
  }

  return {
    allSameShade: undefined,
    flatModeBehavior: FlatModeBehavior.None,
    usedShadesByColorKey,
    ...summarizeUsedShadesByColorKey(usedShadesByColorKey),
  };
}
