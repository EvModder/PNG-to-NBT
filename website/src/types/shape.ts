/**
 * Public API:
 * - ShapePartType
 * - GeneratedShape
 * - ShapeCell
 * - ShapeColorRef
 * - ShapeCoordKey
 * - ShapePart
 *
 * Callers:
 * - src/Index.tsx
 * - src/lib/generationPolicy.ts
 * - src/lib/mixedStepHeights.ts
 * - src/lib/nbtExport.ts
 * - src/lib/placementWarnings.ts
 * - src/lib/previewImageEdits.ts
 * - src/lib/shapeAnalysis.ts
 * - src/lib/shapeAnalysisCache.ts
 * - src/lib/shapeBlocks.ts
 * - src/lib/shapeBlocksStaircase.ts
 * - src/lib/shapeBlocksSuppress.ts
 * - src/lib/shapeGeneration.ts
 * - src/lib/shapeModel.ts
 * - src/lib/suppressClearance.ts
 * - src/lib/suppressLoadMarkers.ts
 * - src/lib/tileGeometryJoined.ts
 * - src/lib/tileGeometryWorkerTypes.ts
 */
import type { ColorRef } from "./color";
import type { BuildMode, FillerRole, SuppressStepDirection } from "./conversion";

// Callers:
// - src/lib/previewImageEdits.ts
// - src/lib/shapeAnalysis.ts
// - src/lib/shapeGeneration.ts
// - src/lib/suppressClearance.ts
// - src/lib/suppressLoadMarkers.ts
export enum ShapePartType {
  SingleColumn = "single_column",
  SuppressStepPhases = "suppress_step_phases",
}

// Callers:
// - src/Index.tsx
// - src/lib/generationPolicy.ts
// - src/lib/nbtExport.ts
// - src/lib/placementWarnings.ts
// - src/lib/previewImageEdits.ts
// - src/lib/shapeAnalysis.ts
// - src/lib/shapeAnalysisCache.ts
// - src/lib/shapeGeneration.ts
// - src/lib/suppressClearance.ts
// - src/lib/suppressLoadMarkers.ts
// - src/lib/tileGeometryJoined.ts
// - src/lib/tileGeometryWorkerTypes.ts
export interface GeneratedShape {
  parts: ShapePart[];
  partType: ShapePartType;
  // Keep clearing schedules tied to their geometry while UI settings change.
  suppressStepLayout?: {
    buildMode: BuildMode.SuppressStepPairs | BuildMode.SuppressStepChecker;
    direction: SuppressStepDirection;
    centerOut: boolean;
  };
  splitExportNames: [string, string] | null;
  // What building at the world's lowest Y would do, whether or not this shape is built that way: save
  // shade fillers inside the map, raise light pixels off the lowest row, or leave one there (blocked).
  worldMinY?: { saves?: boolean; raises?: boolean; blocked?: boolean };
  // Built that way: the lowest blocks sit at the world's lowest Y, with no room below them.
  atWorldMinY?: true;
  // On a Group build above the world's lowest Y:
  // there it would regroup after its raise, and build differently from only raising these blocks.
  // So it is no duplicate of another mode with the same blocks.
  regroupsAtWorldMinY?: true;
  suppressedTransparentVsCollisionCount: number;
}

// Callers:
// - src/lib/placementWarnings.ts
// - src/lib/shapeGeneration.ts
// - src/lib/shapeModel.ts
// Equal cells of a part are one object: a shape's cells are never changed once it is built.
export type ShapeCell = ShapeColorRef | FillerRole[];

// Callers:
// - src/lib/mixedStepHeights.ts
// - src/lib/nbtExport.ts
// - src/lib/placementWarnings.ts
// - src/lib/shapeBlocks.ts
// - src/lib/shapeGeneration.ts
// - src/lib/shapeModel.ts
// Keep pixel identity when a configured filler supplies its color.
export type ShapeColorRef = ColorRef & { fillerRole?: FillerRole };

// Callers:
// - src/lib/shapeBlocksStaircase.ts
// - src/lib/shapeBlocksSuppress.ts
// - src/lib/shapeGeneration.ts
// - src/lib/shapeModel.ts
export type ShapeCoordKey = number;

// Callers:
// - src/lib/nbtExport.ts
// - src/lib/placementWarnings.ts
// - src/lib/shapeAnalysis.ts
// - src/lib/shapeGeneration.ts
// - src/lib/shapeModel.ts
// - src/lib/suppressLoadMarkers.ts
// - src/lib/tileGeometryJoined.ts
export interface ShapePart {
  // Original phase index, unaffected by skipped empty steps or a water-preview part.
  suppressStepIndex?: number;
  cells: Map<ShapeCoordKey, ShapeCell>;
  bounds: {
    // Omitted for ordinary tiles; joined maps can extend east of column 127.
    maxX?: number;
    minY: number;
    maxY: number;
    minZ: number;
    maxZ: number;
  };
  supportFloorYs: ReadonlySet<number>;
}
