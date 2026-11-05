/**
 * Public API:
 * - analyzeBaseGeometry()
 * - analyzeFinalGeometry()
 *
 * Callers:
 * - src/api/generateTile.ts
 * - src/lib/tileGeometry.worker.ts
 */
import { generateShapeMap } from "@/lib/shapeGeneration";
import {
  analyzeFillerNeeds,
  hasNonWaterColorHeightVariance,
  nooblineIsSingleY,
} from "@/lib/shapeAnalysis";
import { getShapeForBuildMode } from "@/lib/generationPolicy";
import { FlatModeBehavior } from "@/lib/colorGridAnalysis";
import { BuildMode, SuppressStepDirection } from "@/types/conversion";
import type {
  TileBaseGeometryWorkerInput,
  TileBaseGeometryWorkerResult,
  TileFinalGeometryWorkerInput,
  TileFinalGeometryWorkerResult,
} from "@/lib/tileGeometryWorkerTypes";

export function analyzeBaseGeometry(input: TileBaseGeometryWorkerInput): TileBaseGeometryWorkerResult {
  const signatures: Partial<Record<BuildMode, string>> | undefined = input.compareModes?.length || input.compactCandidates?.length
    || (!input.compareModes && !input.northlineOnly) ? {} : undefined;
  const generate = (options: Parameters<typeof generateShapeMap>[5]) => generateShapeMap(
    input.colorGrid, input.allSameShade, input.hasWater, input.hasTransparency, false, options);
  const options = {
    layerGap: input.layerGap,
    mixSteps: false,
    includeTransparentBlocks: input.includeTransparentBlocks,
    paletteSeed: input.paletteSeed,
    partyMinHeight: input.partyMinHeight,
    waterSetting: input.waterSetting,
    enableWaterConvenience: input.enableWaterConvenience,
    buildAtWorldMinY: false,
    skipEmptySuppressSteps: true,
    collapseStaircaseModes: !input.northlineOnly && !input.compareModes,
    includeFlatNorthline: !!input.compareModes,
    selectedMode: input.selectedStaircase ?? (input.northlineOnly ? BuildMode.StaircaseNorthline : null),
    compareModes: input.compareModes,
    signatures,
    selectedStepDirection: SuppressStepDirection.EastToWest,
  };
  const baseShapeMap = generate(options);
  let compactMatches: BuildMode[] | undefined;
  if (input.compactCandidates?.length && signatures) {
    const compact: Partial<Record<BuildMode, string>> = {};
    generate({ ...options, partyMinHeight: true, collapseStaircaseModes: false, includeFlatNorthline: false,
      selectedMode: BuildMode.StaircaseParty, compareModes: [BuildMode.StaircaseParty], signatures: compact });
    // On a pure incline tile all staircase variants use the same incline fallback.
    compactMatches = input.compactCandidates.filter(mode => signatures[mode] === compact[BuildMode.StaircaseParty]);
  }
  const baseNorthlineShape = baseShapeMap[BuildMode.StaircaseNorthline] ?? null;
  const isFlatShape = !!baseNorthlineShape
    && (!hasNonWaterColorHeightVariance(baseNorthlineShape) || input.flatModeBehavior !== FlatModeBehavior.None);

  return {
    signatures,
    compactMatches,
    baseShapeMap,
    baseNorthlineShape,
    isFlatShape,
  };
}

export function analyzeFinalGeometry(input: TileFinalGeometryWorkerInput): TileFinalGeometryWorkerResult {
  const shapeMap = generateShapeMap(
    input.colorGrid,
    input.allSameShade,
    input.hasWater,
    input.hasTransparency,
    input.requiresTwoLayerLateShading,
    {
      environmentalPalette: input.environmentalPalette,
      layerGap: input.layerGap,
      mixSteps: input.mixSteps,
      mixedStepMaxHeight: input.mixedStepMaxHeight,
      mixedStepPalette: input.mixedStepPalette,
      groundedStepColors: input.groundedStepColors,
      includeTransparentBlocks: input.includeTransparentBlocks,
      paletteSeed: input.paletteSeed,
      partyMinHeight: input.partyMinHeight,
      waterSetting: input.waterSetting,
      enableWaterConvenience: input.enableWaterConvenience,
      buildAtWorldMinY: input.buildAtWorldMinY,
      skipEmptySuppressSteps: input.skipEmptySuppressSteps,
      minSuppressStepOffset: input.minSuppressStepOffset,
      uniformSuppressStepSpacing: input.uniformSuppressStepSpacing,
      keepSuppressExtras: input.keepSuppressExtras,
      suppress2LayerLatePairY: input.suppress2LayerLatePairY,
      useCrubTech: input.useCrubTech,
      collapseStaircaseModes: input.collapseStaircaseModes,
      includeFlatNorthline: input.includeFlatNorthline,
      selectedMode: input.buildMode,
      selectedStepDirection: input.selectedStepDirection,
      suppressCenterOut: input.suppressCenterOut,
    },
  );
  const northlineShape = shapeMap[BuildMode.StaircaseNorthline] ?? null;
  const supportShape = input.buildMode === BuildMode.Flat
    ? northlineShape
    : getShapeForBuildMode(shapeMap, input.buildMode, input.isFlatShape);

  return {
    shapeMap,
    northlineShape,
    supportShape,
    fillerNeedStats: supportShape ? analyzeFillerNeeds(supportShape) : null,
    northRowSingleLine: supportShape ? nooblineIsSingleY(supportShape) : true,
  };
}
