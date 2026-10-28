/**
 * Continuous staircase geometry, partitioned back into tiles for the existing UI.
 *
 * Public API:
 * - getJoinedSelection()
 * - getJoinedFlatAnalysis()
 * - getJoinedMapGeometry()
 *
 * Callers:
 * - src/Index.tsx
 */
import type { ParsedColorGridTile } from "./colorGridParsing";
import type { TileFinalGeometryWorkerInput, TileFinalGeometryWorkerResult } from "./tileGeometryWorkerTypes";
import { getTileFinalGeometry } from "./tileGeometryWorkerClient";
import { parseShapeCoordKey, toShapeCoordKey } from "./shapeModel";
import { analyzeFillerNeeds, nooblineIsSingleY } from "./shapeAnalysis";
import { FlatModeBehavior, analyzeFlatModeBehavior } from "./colorGridAnalysis";
import { getStaircaseLandLevel } from "./shapeBlocksStaircase";
import type { GeneratedShape, ShapePart } from "@/types/shape";
import { MAP_SIZE } from "@/utils/color";
import { BuildMode } from "@/types/conversion";

// Preserve tile-shape identity for material caches without retaining evicted geometry.
const partitionCache = new WeakMap<GeneratedShape, Map<number, TileFinalGeometryWorkerResult>>();
let lastFlat: { key: string; analysis: { flatModeBehavior: FlatModeBehavior; worldMinY?: GeneratedShape["worldMinY"] } } | undefined;
// Joins span at most 32 tiles per side.
const tileKey = (col: number, row: number) => row * 64 + col;

export function getJoinedSelection(tiles: readonly ParsedColorGridTile[]) {
  if (tiles.length < 2) return null;
  let minCol = Infinity, maxCol = -Infinity, minRow = Infinity, maxRow = -Infinity;
  for (const tile of tiles) {
    minCol = Math.min(minCol, tile.col);
    maxCol = Math.max(maxCol, tile.col);
    minRow = Math.min(minRow, tile.row);
    maxRow = Math.max(maxRow, tile.row);
  }
  const cols = maxCol - minCol + 1, rows = maxRow - minRow + 1;
  // Bound packed coordinates and the size of a single worker job.
  if (cols * rows !== tiles.length || cols > 32 || rows > 32 || tiles.length > 256) return null;
  return { tiles, minCol, minRow, width: cols * MAP_SIZE, depth: rows * MAP_SIZE };
}

type JoinedSelection = NonNullable<ReturnType<typeof getJoinedSelection>>;

const getJoinedKey = ({ tiles, minCol, minRow }: JoinedSelection) =>
  `joined:${tiles.map(tile => `${tile.col - minCol},${tile.row - minRow}:${tile.cacheKey}`).sort().join(";")}`;

function buildJoinedGrid({ tiles, minCol, minRow, width, depth }: JoinedSelection) {
  const grid = Array.from({ length: width }, () => Array<TileFinalGeometryWorkerInput["colorGrid"][number][number]>(depth));
  for (const tile of tiles) {
    const dx = (tile.col - minCol) * MAP_SIZE, dz = (tile.row - minRow) * MAP_SIZE;
    for (let x = 0; x < MAP_SIZE; ++x) {
      const src = tile.colorGrid[x], dest = grid[dx + x];
      for (let z = 0; z < MAP_SIZE; ++z) dest[dz + z] = src[z];
    }
  }
  return grid;
}

// Flat mode for the selection as one build.
// Tiles that are flat alone can still step at a shared edge (None),
// and a transparent row above an edge changes which pixels are south of transparency.
// A level area with nothing below it can use the world's lowest Y in place of those pixels' fillers.
export function getJoinedFlatAnalysis(selection: JoinedSelection, topAlignedWater: boolean) {
  const key = `${getJoinedKey(selection)}|${topAlignedWater}`;
  if (lastFlat?.key !== key) {
    const grid = buildJoinedGrid(selection);
    const { level, lowest } = getStaircaseLandLevel(grid, topAlignedWater);
    // Flat and light pixels south of transparency together can only be level with fillers, above Y=0.
    const toggleable = analyzeFlatModeBehavior(grid) === FlatModeBehavior.ToggleableBuildAtWorldMinY;
    lastFlat = { key, analysis: !level ? { flatModeBehavior: FlatModeBehavior.None } : {
      flatModeBehavior: toggleable ? FlatModeBehavior.ToggleableBuildAtWorldMinY : FlatModeBehavior.Plain,
      ...(toggleable && lowest ? { worldMinY: { saves: true } } : {}),
    } };
  }
  return lastFlat.analysis;
}

export async function getJoinedMapGeometry(
  selection: JoinedSelection,
  options: Pick<TileFinalGeometryWorkerInput, "environmentalPalette" | "buildMode" | "paletteSeed" | "partyMinHeight"
    | "hasWater" | "hasTransparency" | "includeTransparentBlocks" | "waterSetting" | "enableWaterConvenience" | "buildAtWorldMinY" | "selectedStepDirection">,
  onPending: () => void,
  signal?: AbortSignal,
) {
  signal?.throwIfAborted();
  const { tiles, minCol, minRow, width, depth } = selection;
  const result = await getTileFinalGeometry(getJoinedKey(selection), {
    ...options,
    buildJoinedGrid: () => buildJoinedGrid(selection),
    requiresTwoLayerLateShading: false, isFlatShape: options.buildMode === BuildMode.Flat,
    layerGap: 0, suppress2LayerLatePairY: 0, useCrubTech: false, mixSteps: false,
    mixedStepMaxHeight: 0, skipEmptySuppressSteps: true, minSuppressStepOffset: 1,
    uniformSuppressStepSpacing: true, keepSuppressExtras: false, collapseStaircaseModes: false,
    includeFlatNorthline: options.buildMode === BuildMode.Flat, suppressCenterOut: false,
  }, onPending, signal);
  const shape = result.supportShape;
  if (!shape) throw new Error("No joined staircase geometry was generated.");
  let tileResults = partitionCache.get(shape);
  if (!tileResults) {
    const tileParts = new Map<number, ShapePart[]>();
    // Each tile keeps its share of the combined bounds, so that its counts cover the fillers the export keeps.
    for (const tile of tiles) tileParts.set(tileKey(tile.col - minCol, tile.row - minRow), shape.parts.map(part => {
      const dz = (tile.row - minRow) * MAP_SIZE;
      return {
        ...part, cells: new Map(),
        bounds: { ...part.bounds, maxX: MAP_SIZE - 1, minZ: Math.max(dz ? 0 : -1, part.bounds.minZ - dz), maxZ: Math.min(MAP_SIZE - 1, part.bounds.maxZ - dz) },
      };
    }));
    for (const [index, part] of shape.parts.entries()) for (const [coord, cell] of part.cells) {
      const [x, y, z] = parseShapeCoordKey(coord);
      const col = Math.floor(x / MAP_SIZE), row = Math.max(0, Math.floor(z / MAP_SIZE));
      const target = tileParts.get(tileKey(col, row))?.[index];
      if (target) target.cells.set(toShapeCoordKey(x - col * MAP_SIZE, y, z - row * MAP_SIZE), cell);
    }
    tileResults = new Map([...tileParts].map(([key, parts]) => {
      const supportShape: GeneratedShape = { ...shape, parts };
      return [key, {
        supportShape, shapeMap: { [options.buildMode]: supportShape },
        northlineShape: options.buildMode === BuildMode.Flat || options.buildMode === BuildMode.StaircaseNorthline ? supportShape : null,
        fillerNeedStats: analyzeFillerNeeds(supportShape), northRowSingleLine: nooblineIsSingleY(supportShape),
      }];
    }));
    partitionCache.set(shape, tileResults);
  }
  return {
    shape, footprint: { width, depth }, hasTransparency: options.hasTransparency, buildMode: options.buildMode,
    tiles: new Map(tiles.map(tile => [tile, tileResults.get(tileKey(tile.col - minCol, tile.row - minRow))!])),
  };
}
