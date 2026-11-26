/**
 * Shared generation policy, independent of UI state and storage.
 *
 * Public API:
 * - WATER_DROP_INPUT_ORDER
 * - WaterDropShade
 * - CRUBTECH_WATER_DROPS
 * - normalizeUsedWaterDrops()
 * - getUsedWaterShades()
 * - resolveTileWaterSetting()
 * - getFlatBuildAtWorldMinYEligible()
 * - getBuildAtWorldMinYEligibleForBuildMode()
 * - getShapeForBuildMode()
 * - getPaletteSeedOffset()
 * - getTwoLayerSpacing()
 * - shouldAssumeSupportFloor()
 *
 * Callers:
 * - src/Index.tsx
 * - src/api/generateTile.ts
 * - src/lib/tileGeometry.ts
 */
import {
  DEFAULT_CRUBTECH_DARK_WATER_DROP, DEFAULT_CRUBTECH_FLAT_WATER_DROP, DEFAULT_CRUBTECH_LIGHT_WATER_DROP,
  DEFAULT_CRUBTECH_LAYER_GAP, DEFAULT_CRUBTECH_LATE_PAIRS_GAP, DEFAULT_SUPPRESS_2LAYER_LATE_PAIRS_GAP,
} from "@/data/defaultSettings";
import { BASE_COLORS, WATER_BASE_INDEX } from "@/data/mapColors";
import { Shade } from "@/types/color";
import { BuildMode } from "@/types/conversion";
import { SupportMode } from "@/types/ui";
import type { GeneratedShape } from "@/types/shape";
import { buildModeUsesWorldMinYGeometry, isCrubTechBuildMode, isStaircaseBuildMode } from "@/utils/conversion";
import { FlatModeBehavior, type WaterDrops, type deriveImageStats } from "./colorGridAnalysis";
import { getColorRefKey, type ColorRefKey } from "./colorRefs";
import { isFillerDisabled } from "./fillerRules";
import type { TileBaseGeometryWorkerResult, TileWaterSetting } from "./tileGeometryWorkerTypes";

type TileBaseAnalysis = TileBaseGeometryWorkerResult & {
  flatModeBehavior: FlatModeBehavior;
};
const EMPTY_USED_WATER_SHADES: ReadonlySet<Shade> = new Set();

// Party has no assumed platform; explicit flat-map supports replace it.
// Callers:
// - src/Index.tsx
// - src/api/generateTile.ts
export function shouldAssumeSupportFloor(assumeFloor: boolean, mode: BuildMode, support: SupportMode, block: string): boolean {
  return assumeFloor && mode !== BuildMode.StaircaseParty
    && !(mode === BuildMode.Flat && support !== SupportMode.None && !!block.trim() && !isFillerDisabled(block));
}

// Callers:
// - src/Index.tsx
// - src/api/generateTile.ts
export function getTwoLayerSpacing(
  support: SupportMode, layerGap: number, latePairsGap: number, crubTech: boolean, minimumLayerGap = 2,
) {
  const minLayerGap = Math.max(minimumLayerGap, support === SupportMode.Fragile || support === SupportMode.All ? 3 : 2);
  layerGap = crubTech ? DEFAULT_CRUBTECH_LAYER_GAP : Math.max(minLayerGap, layerGap);
  const upperY = Math.max(1, layerGap);
  const maxLatePairsGap = Math.max(1, 64 - upperY);
  const requestedGap = Number.isFinite(latePairsGap) ? Math.trunc(latePairsGap) : DEFAULT_SUPPRESS_2LAYER_LATE_PAIRS_GAP;
  latePairsGap = crubTech ? DEFAULT_CRUBTECH_LATE_PAIRS_GAP : Math.max(1, Math.min(maxLatePairsGap, requestedGap));
  return { minLayerGap, layerGap, maxLatePairsGap, latePairsGap, latePairY: upperY + latePairsGap };
}

export const WATER_DROP_INPUT_ORDER = [Shade.Light, Shade.Flat, Shade.Dark] as const;
export type WaterDropShade = typeof WATER_DROP_INPUT_ORDER[number];
export const CRUBTECH_WATER_DROPS = [
  DEFAULT_CRUBTECH_DARK_WATER_DROP,
  DEFAULT_CRUBTECH_FLAT_WATER_DROP,
  DEFAULT_CRUBTECH_LIGHT_WATER_DROP,
] as const satisfies WaterDrops;
const CRUBTECH_SHAPE_WATER_DROPS = CRUBTECH_WATER_DROPS.map(drop => drop + 1) as [...WaterDrops];

const STAIRCASE_DEDUP_FALLBACK_ORDER = [
  BuildMode.StaircaseNorthline,
  BuildMode.StaircaseSouthline,
  BuildMode.StaircaseClassic,
  BuildMode.StaircaseValley,
  BuildMode.StaircaseGroup,
  BuildMode.StaircaseParty,
] as const satisfies readonly BuildMode[];

// Callers:
// - src/Index.tsx
// - src/lib/tileGeometry.ts
export function getShapeForBuildMode(
  shapeMap: Partial<Record<BuildMode, GeneratedShape>>,
  buildMode: BuildMode,
  isFlatShape: boolean,
): GeneratedShape | null {
  if (buildMode === BuildMode.Flat) return isFlatShape ? (shapeMap[BuildMode.StaircaseNorthline] ?? null) : null;
  const direct = shapeMap[buildMode] ?? null;
  if (direct) return direct;
  if (!isStaircaseBuildMode(buildMode)) return null;
  const inclineFallback = shapeMap[BuildMode.InclineUp] ?? shapeMap[BuildMode.InclineDown] ?? null;
  if (inclineFallback) return inclineFallback;
  const buildModeIndex = STAIRCASE_DEDUP_FALLBACK_ORDER.indexOf(buildMode as typeof STAIRCASE_DEDUP_FALLBACK_ORDER[number]);
  if (buildModeIndex < 0) return null;
  for (let i = buildModeIndex - 1; i >= 0; --i) {
    const fallback = shapeMap[STAIRCASE_DEDUP_FALLBACK_ORDER[i]];
    if (fallback) return fallback;
  }
  return null;
}

function hashString32(input: string): number {
  let hash = 2166136261 >>> 0;
  for (let i = 0; i < input.length; ++i) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash >>> 0;
}

// Callers:
// - src/Index.tsx
// - src/api/generateTile.ts
export function getPaletteSeedOffset(blockMapping: Record<number, string>): number {
  const serialized = Array.from({ length: BASE_COLORS.length - 1 }, (_, i) => `${i + 1}:${blockMapping[i + 1] ?? ""}`).join("|");
  return hashString32(serialized);
}

export function normalizeUsedWaterDrops(
  rawDrops: Record<WaterDropShade, number>,
  usedWaterShades: ReadonlySet<Shade>,
  preferredFirstShade?: WaterDropShade,
): readonly [dark: number, flat: number, light: number] {
  const next: [number, number, number] = [
    Math.max(0, rawDrops[Shade.Dark] || 0),
    Math.max(0, rawDrops[Shade.Flat] || 0),
    Math.max(0, rawDrops[Shade.Light] || 0),
  ];
  const usedValues = new Set<number>();
  const orderedShades = preferredFirstShade === undefined
    ? WATER_DROP_INPUT_ORDER
    : [preferredFirstShade, ...WATER_DROP_INPUT_ORDER.filter(shade => shade !== preferredFirstShade)];

  for (const shade of orderedShades) {
    if (!usedWaterShades.has(shade)) continue;
    let value = next[shade];
    while (usedValues.has(value)) ++value;
    next[shade] = value;
    usedValues.add(value);
  }

  return next;
}

export function getUsedWaterShades(
  usedShadesByColorKey: ReadonlyMap<ColorRefKey, ReadonlySet<Shade>>,
): ReadonlySet<Shade> {
  return usedShadesByColorKey.get(getColorRefKey({ id: WATER_BASE_INDEX, isCustom: false })) ?? EMPTY_USED_WATER_SHADES;
}

export function resolveTileWaterSetting(
  stats: ReturnType<typeof deriveImageStats>,
  mode: BuildMode,
  belowPlatformWater: boolean,
  crubTech: boolean,
  usesWaterForWater: boolean,
  drops: WaterDrops,
): TileWaterSetting {
  const shades = getUsedWaterShades(stats.usedShadesByColorKey);
  const crubTechWater = crubTech && isCrubTechBuildMode(mode);
  if ((belowPlatformWater || crubTechWater) && shades.size > 0) {
    const effectiveDrops = crubTechWater ? CRUBTECH_SHAPE_WATER_DROPS : drops;
    return { kind: "below-platform", drops: effectiveDrops.map((drop, shade) => shades.has(shade) ? drop : 0) as [...WaterDrops] };
  }
  // Preserve leaf/ice staircase convenience placement outside flat land.
  if ((shades.has(Shade.Dark) || shades.has(Shade.Flat)) && (usesWaterForWater || stats.hasOnlyFlatLand)) {
    return { kind: "top-aligned" };
  }
  return undefined;
}

// Every build is placed at the world's lowest Y together: one that would lose a light pixel there rules it out for all.
// So do supports under the lowest blocks, which would take their place.
function isWorldMinYEligible(
  tiles: readonly TileBaseAnalysis[], assumeFloor: boolean,
  getShape: (tile: TileBaseAnalysis) => GeneratedShape | null | undefined, flat = false,
): boolean {
  const states = tiles.map(tile => getShape(tile)?.worldMinY);
  // A flat build cannot raise its light pixels.
  return assumeFloor && !states.some(state => state?.blocked || (flat && state?.raises))
    && tiles.some((tile, index) => states[index]?.saves && (!flat || tile.flatModeBehavior === FlatModeBehavior.ToggleableBuildAtWorldMinY));
}

export function getFlatBuildAtWorldMinYEligible(
  tileBaseAnalyses: readonly TileBaseAnalysis[],
  applySupportFloorYs: boolean,
): boolean {
  return isWorldMinYEligible(tileBaseAnalyses, applySupportFloorYs, tile => tile.baseNorthlineShape, true);
}

export function getBuildAtWorldMinYEligibleForBuildMode(
  tileBaseAnalyses: readonly TileBaseAnalysis[],
  buildMode: BuildMode,
  applySupportFloorYs: boolean,
): boolean {
  if (!buildModeUsesWorldMinYGeometry(buildMode)) return false;
  if (buildMode === BuildMode.Flat) {
    return getFlatBuildAtWorldMinYEligible(tileBaseAnalyses, applySupportFloorYs);
  }
  return isWorldMinYEligible(tileBaseAnalyses, applySupportFloorYs, tile => getShapeForBuildMode(tile.baseShapeMap, buildMode, tile.isFlatShape));
}
