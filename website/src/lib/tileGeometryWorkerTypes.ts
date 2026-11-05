/**
 * Public API:
 * - TileWaterSetting
 * - TileBaseGeometryWorkerInput
 * - TileBaseGeometryWorkerResult
 * - TileFinalGeometryWorkerInput
 * - TileFinalGeometryWorkerResult
 * - TileGeometryWorkerRequest
 * - TileGeometryWorkerResponse
 *
 * Callers:
 * - src/Index.tsx
 * - src/lib/generationPolicy.ts
 * - src/lib/tileGeometry.ts
 * - src/lib/tileGeometry.worker.ts
 * - src/lib/tileGeometryJoined.ts
 * - src/lib/tileGeometryWorkerClient.ts
 */
import type { ColorGrid, Shade } from "@/types/color";
import type { getEnvironmentalSettings } from "./environmentalSupport";
import type { GeneratedShape } from "@/types/shape";
import { BuildMode, FillerRole, SuppressStepDirection, type MixedStepPalette } from "@/types/conversion";
import { FlatModeBehavior, type WaterDrops } from "@/lib/colorGridAnalysis";
import type { ColorRefKey } from "./colorRefs";

// Callers:
// - src/Index.tsx
// - src/lib/generationPolicy.ts
// - src/lib/tileGeometryWorkerClient.ts
export type TileWaterSetting =
  | { kind: "below-platform"; drops: WaterDrops }
  | { kind: "top-aligned" }
  | undefined;

// Callers:
// - src/lib/tileGeometry.ts
// - src/lib/tileGeometryWorkerClient.ts
export type TileBaseGeometryWorkerInput = {
  northlineOnly?: boolean;
  compareModes?: readonly BuildMode[];
  compactCandidates?: readonly BuildMode[];
  selectedStaircase?: BuildMode;
  colorGrid: ColorGrid;
  allSameShade?: Shade;
  hasWater: boolean;
  hasTransparency: boolean;
  includeTransparentBlocks: boolean;
  waterSetting: TileWaterSetting;
  flatModeBehavior: FlatModeBehavior;
  layerGap: number;
  paletteSeed: number;
  partyMinHeight?: boolean;
  enableWaterConvenience: boolean;
};

// Callers:
// - src/lib/generationPolicy.ts
// - src/lib/tileGeometry.ts
// - src/lib/tileGeometryWorkerClient.ts
export type TileBaseGeometryWorkerResult = {
  signatures?: Partial<Record<BuildMode, string>>;
  compactMatches?: BuildMode[];
  baseShapeMap: Partial<Record<BuildMode, GeneratedShape>>;
  baseNorthlineShape: GeneratedShape | null;
  isFlatShape: boolean;
};

// Callers:
// - src/lib/tileGeometry.ts
// - src/lib/tileGeometryJoined.ts
// - src/lib/tileGeometryWorkerClient.ts
export type TileFinalGeometryWorkerInput = {
  environmentalPalette?: ReturnType<typeof getEnvironmentalSettings>["palette"];
  colorGrid: ColorGrid;
  allSameShade?: Shade;
  hasWater: boolean;
  hasTransparency: boolean;
  requiresTwoLayerLateShading: boolean;
  includeTransparentBlocks: boolean;
  waterSetting: TileWaterSetting;
  buildAtWorldMinY: boolean;
  buildMode: BuildMode;
  isFlatShape: boolean;
  layerGap: number;
  suppress2LayerLatePairY: number;
  useCrubTech: boolean;
  mixSteps: boolean;
  mixedStepMaxHeight: number;
  mixedStepPalette?: MixedStepPalette;
  groundedStepColors?: readonly ColorRefKey[];
  paletteSeed: number;
  partyMinHeight?: boolean;
  enableWaterConvenience: boolean;
  skipEmptySuppressSteps: boolean;
  minSuppressStepOffset: number;
  uniformSuppressStepSpacing: boolean;
  keepSuppressExtras: boolean;
  collapseStaircaseModes: boolean;
  includeFlatNorthline: boolean;
  selectedStepDirection: SuppressStepDirection;
  suppressCenterOut: boolean;
};

// Callers:
// - src/lib/tileGeometry.ts
// - src/lib/tileGeometryJoined.ts
// - src/lib/tileGeometryWorkerClient.ts
export type TileFinalGeometryWorkerResult = {
  shapeMap: Partial<Record<BuildMode, GeneratedShape>>;
  northlineShape: GeneratedShape | null;
  supportShape: GeneratedShape | null;
  fillerNeedStats: { roleCounts: Map<FillerRole, number> } | null;
  northRowSingleLine: boolean;
};

// Callers:
// - src/lib/tileGeometry.worker.ts
// - src/lib/tileGeometryWorkerClient.ts
export type TileGeometryWorkerRequest =
  | { id: number; tileCacheKey: string; type: "base"; input: TileBaseGeometryWorkerInput }
  | { id: number; tileCacheKey: string; type: "final"; input: TileFinalGeometryWorkerInput };

// Callers:
// - src/lib/tileGeometry.worker.ts
export type TileGeometryWorkerResponse =
  | { id: number; type: "base"; result: TileBaseGeometryWorkerResult }
  | { id: number; type: "final"; result: TileFinalGeometryWorkerResult }
  | { id: number; error: string };
