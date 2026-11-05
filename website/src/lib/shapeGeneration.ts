/**
 * Public API:
 * - generateShapeMap()
 *
 * Callers:
 * - src/lib/tileGeometry.ts
 */
import {
  buildModeUsesLayerGap,
  buildModeUsesWorldMinYGeometry,
  isSuppressStepsBuildMode,
  isSuppressBuildMode,
  buildModeUsesPaletteSeed,
  isStaircaseBuildMode,
} from "@/utils/conversion";
import { FillerRole, BuildMode, STAIRCASE_PRIORITY, SuppressStepDirection, type MixedStepPalette } from "@/types/conversion";
import { Shade, type ColorGrid, type ShadedColorRef } from "@/types/color";
import { ShapePartType, type GeneratedShape, type ShapeCell, type ShapeColorRef, type ShapeCoordKey, type ShapePart } from "@/types/shape";
import { MAP_SIZE, isTransparentColor, isWaterColor } from "@/utils/color";
import { createHashState, getHashId, mixUint32 } from "@/utils/hash";
import type { WaterDrops } from "./colorGridAnalysis";
import { NO_SUPPORT_FLOORS, parseShapeCoordKey, toShapeCoordKey } from "./shapeModel";
import { buildSuppressStepPhases } from "./suppressSteps";
import {
  COLUMN_COORD_Z_SIZE, getWaterDepth, isWaterBlock, makeFillerBlock, parseColumnCoordKey, toColumnCoordKey, type ColumnCoordKey,
  type ColumnPixelCache, type FillerCandidate, type ShapeBlock,
} from "./shapeBlocks";
import {
  buildBelowPlatformWaterPreviewBlocks, buildStepPhaseBlocks, buildSuppressDualLayerBlocks, buildSuppressSplitCheckerBlockSets,
  buildSuppressSplitRowBlockSets, getSuppressStepAxis, type GroundedPixels, type TwoLayerSuppressBuildMode,
} from "./shapeBlocksSuppress";
import {
  addStaircaseWaterConvenienceFillers, applyColumnYOffsets, applyStaircaseVariantGroupPostProcess, applyStaircaseVariantParty,
  applyStaircaseVariantValley, buildBelowPlatformWaterBlocks, buildInclineBlocks, buildStaircaseBlocks, buildTransparentStaircaseBlocks,
  getStaircaseClassicColumnOffsets, getStaircaseSouthlineColumnOffsets, planWorldMinY, type StaircaseInternalBuildMode,
  type TransparentPlacementBuildMode,
} from "./shapeBlocksStaircase";
import { getSupportedStepHeights } from "./mixedStepHeights";
import { getColorRefKey, type ColorRefKey } from "./colorRefs";
import type { getEnvironmentalSettings } from "./environmentalSupport";

type ShapeBounds = ShapePart["bounds"];
type SuppressStepSpacing = { minimum: number; uniform: boolean; keepExtras: boolean };
interface RawShapePart {
  suppressStepIndex?: number;
  blocks: ShapeBlock[];
  loweredWaterBlocks: ShapeBlock[];
  fillerCandidates: FillerCandidate[];
  bounds: ShapeBounds;
  supportFloorYs: ReadonlySet<number>;
  suppressedTransparentVsCollisionCount: number;
  worldMinY?: GeneratedShape["worldMinY"];
  regroupsAtWorldMinY?: boolean;
  // The lowest blocks sit at the world's lowest Y, with their shade fillers left out.
  atWorldMinY?: boolean;
}

type StepPhasePartsBuildResult = {
  parts: RawShapePart[];
  hasAnyEmptyPhase: boolean;
};

type StaircaseWaterSetting =
  | { kind: "below-platform"; drops: WaterDrops }
  | { kind: "top-aligned" };

type StepwiseBuildMode = BuildMode.SuppressStepPairs | BuildMode.SuppressStepChecker;
type InternalBuildMode =
  | BuildMode.InclineUp
  | BuildMode.InclineDown
  | BuildMode.StaircaseNorthline
  | BuildMode.StaircaseSouthline
  | BuildMode.StaircaseClassic
  | BuildMode.StaircaseValley
  | BuildMode.StaircaseGroup
  | BuildMode.StaircaseParty
  | BuildMode.SuppressSplitRow
  | BuildMode.SuppressSplitChecker
  | BuildMode.SuppressStepPairs
  | BuildMode.SuppressStepChecker
  | BuildMode.Suppress2LayerLateFillers
  | BuildMode.Suppress2LayerLatePairs;
type ShapeCacheKeyId = string & { readonly __shapeCacheKeyId: unique symbol };
type GeneratedShapeSignatureId = string & { readonly __generatedShapeSignatureId: unique symbol };
type CachedGeneratedShape = {
  shape: GeneratedShape;
  signatureId?: GeneratedShapeSignatureId;
};
const BASE_SUPPRESS_BUILD_MODES: InternalBuildMode[] = [
  BuildMode.SuppressSplitRow,
  BuildMode.SuppressSplitChecker,
  BuildMode.SuppressStepPairs,
  BuildMode.SuppressStepChecker,
];

function assertUnhandledBuildMode(buildMode: never, context: string): never {
  throw new Error(`Unhandled BuildMode in ${context}: ${String(buildMode)}`);
}

function getCanonicalBuildMode(buildMode: BuildMode): InternalBuildMode {
  switch (buildMode) {
    case BuildMode.Flat:
      return BuildMode.StaircaseNorthline;
    case BuildMode.Suppress2Layer:
      return BuildMode.Suppress2LayerLateFillers;
    default:
      return buildMode;
  }
}

function getRequestedStaircaseModes(
  selectedMode: BuildMode | null,
  allSameShade: Shade | undefined,
  hasWater: boolean,
  hasTransparency: boolean,
  collapseStaircaseModes: boolean,
  includeFlatNorthline: boolean,
): TransparentPlacementBuildMode[] {
  if (!hasTransparency && !hasWater &&
    (allSameShade === Shade.Dark || allSameShade === Shade.Light)) {
    return [allSameShade === Shade.Dark ? BuildMode.InclineUp : BuildMode.InclineDown];
  }
  if (collapseStaircaseModes) return [...STAIRCASE_PRIORITY];

  const requested = new Set<TransparentPlacementBuildMode>();
  if (includeFlatNorthline) requested.add(BuildMode.StaircaseNorthline);
  if (selectedMode && isStaircaseBuildMode(selectedMode)) {
    requested.add(getCanonicalBuildMode(selectedMode) as TransparentPlacementBuildMode);
  }
  return [...requested];
}

interface GridShapeCache extends ColumnPixelCache {
  shapes: Map<ShapeCacheKeyId, CachedGeneratedShape>;
  rawParts: Map<ShapeCacheKeyId, RawShapePart[]>;
  staircaseBaseBlocks: Map<number, ShapeBlock[]>;
  // Per-mode staircase layouts, before water convenience fillers and lowered-water overlays.
  staircaseVariantBlocks: Map<string, ShapeBlock[]>;
  // Cached vertical spacing between suppress step phases for this image.
  stepPhaseYOffsets: Map<number, number>;
  mixedStepColumnHeights?: Map<number | string, Map<number, Uint8Array>>;
}

const SHAPE_CACHE = new WeakMap<ColorGrid, GridShapeCache>();

function getGridShapeCache(colorGrid: ColorGrid): GridShapeCache {
  let cache = SHAPE_CACHE.get(colorGrid);
  if (cache) return cache;
  cache = {
    shapes: new Map(),
    rawParts: new Map(),
    columnPixelsByZ: new Map(),
    columnNonWaterPixelsByZ: new Map(),
    staircaseBaseBlocks: new Map(),
    staircaseVariantBlocks: new Map(),
    stepPhaseYOffsets: new Map(),
  };
  SHAPE_CACHE.set(colorGrid, cache);
  return cache;
}

// Signatures need role identity, not the same role-name characters for every cell.
const FILLER_ROLE_SIGNATURE_IDS = new Map(Object.values(FillerRole).map((role, index) => [role, index]));

function mixString(state: ReturnType<typeof createHashState>, value: string): void {
  for (let i = 0; i < value.length; ++i) mixUint32(state, value.charCodeAt(i));
  mixUint32(state, 0xff);
}

function getGeneratedShapeSignatureId(shape: GeneratedShape): GeneratedShapeSignatureId {
  const state = createHashState();
  mixString(state, shape.partType);
  mixUint32(state, shape.regroupsAtWorldMinY ? 1 : 0);
  mixString(state, shape.splitExportNames?.[0] ?? "");
  mixString(state, shape.splitExportNames?.[1] ?? "");
  mixUint32(state, shape.suppressedTransparentVsCollisionCount);
  mixUint32(state, shape.parts.length);

  for (const part of shape.parts) {
    if (part.suppressStepIndex !== undefined) mixUint32(state, part.suppressStepIndex);
    mixUint32(state, part.bounds.minY);
    mixUint32(state, part.bounds.maxY);
    mixUint32(state, part.bounds.minZ);
    mixUint32(state, part.bounds.maxZ);
    const floorYs = [...part.supportFloorYs].sort((a, b) => a - b);
    mixUint32(state, floorYs.length);
    for (const floorY of floorYs) mixUint32(state, floorY);

    const coords = new Float64Array(part.cells.size);
    let index = 0;
    for (const coord of part.cells.keys()) coords[index++] = coord;
    coords.sort();
    mixUint32(state, coords.length);
    for (const coord of coords) {
      const cell = part.cells.get(coord)!;
      mixUint32(state, coord);
      mixUint32(state, Math.floor(coord / 0x100000000));
      if (!Array.isArray(cell)) {
        mixUint32(state, 0);
        mixUint32(state, cell.isCustom ? 1 : 0);
        mixUint32(state, cell.id);
        continue;
      }

      mixUint32(state, 1);
      const roles = cell.length > 1 ? [...cell].sort() : cell;
      mixUint32(state, roles.length);
      for (const role of roles) mixUint32(state, FILLER_ROLE_SIGNATURE_IDS.get(role)!);
    }
  }

  return getHashId(state) as GeneratedShapeSignatureId;
}

function cloneShapeBlocks(blocks: ShapeBlock[]): ShapeBlock[] {
  return blocks.map(block => ({
    x: block.x,
    y: block.y,
    z: block.z,
    ref: block.ref.kind === "color" ? { kind: "color", color: block.ref.color } : { kind: "filler", role: block.ref.role },
  }));
}

function buildFillerCandidates(blocks: ShapeBlock[], occupiedExtraBlocks: ShapeBlock[] = []): FillerCandidate[] {
  const occupied = new Set<ShapeCoordKey>();
  for (const block of blocks) occupied.add(toShapeCoordKey(block.x, block.y, block.z));
  for (const block of occupiedExtraBlocks) occupied.add(toShapeCoordKey(block.x, block.y, block.z));

  const byCoord = new Map<ShapeCoordKey, FillerCandidate>();
  const ensureCandidate = (x: number, y: number, z: number) => {
    const coord = toShapeCoordKey(x, y, z);
    if (occupied.has(coord)) return null;
    let candidate = byCoord.get(coord);
    if (!candidate) {
      candidate = { x, y, z, roles: [] };
      byCoord.set(coord, candidate);
    }
    return candidate;
  };
  const addCandidate = (x: number, y: number, z: number, role: FillerRole) => {
    const candidate = ensureCandidate(x, y, z);
    if (candidate && !candidate.roles.includes(role)) candidate.roles.push(role);
  };

  const maxY = new Map<ColumnCoordKey, number>();
  const minY = new Map<ColumnCoordKey, number>();
  const maxColorY = new Map<ColumnCoordKey, number>();
  const waterRange = new Map<ColumnCoordKey, { minY: number; maxY: number }>();
  for (const block of blocks) {
    const coord = toColumnCoordKey(block.x, block.z);
    const current = maxY.get(coord);
    if (current === undefined || block.y > current) maxY.set(coord, block.y);
    const currentBottom = minY.get(coord);
    if (currentBottom === undefined || block.y < currentBottom) minY.set(coord, block.y);
    if (block.ref.kind === "color") {
      const colorCurrent = maxColorY.get(coord);
      if (colorCurrent === undefined || block.y > colorCurrent) maxColorY.set(coord, block.y);
    }
    addCandidate(block.x, block.y - 1, block.z, FillerRole.SupportAll);
    if (isWaterBlock(block)) {
      const range = waterRange.get(coord);
      if (range) {
        if (block.y < range.minY) range.minY = block.y;
        if (block.y > range.maxY) range.maxY = block.y;
      } else {
        waterRange.set(coord, { minY: block.y, maxY: block.y });
      }
    }
  }

  let width = MAP_SIZE, depth = MAP_SIZE;
  for (const block of blocks) {
    width = Math.max(width, block.x + 1);
    depth = Math.max(depth, block.z + 1);
  }
  const groundedColumns = Array.from({ length: width }, () => Array<boolean>(depth).fill(false));
  const sortedTopEntries = [...maxY.entries()].sort((a, b) => {
    // Packed column keys sort by X; within each X, visit Z south-to-north.
    const columnDelta = Math.floor(a[0] / COLUMN_COORD_Z_SIZE) - Math.floor(b[0] / COLUMN_COORD_Z_SIZE);
    return columnDelta || b[0] - a[0];
  });
  const hasGroundedNeighborConnection = (coord: ColumnCoordKey, neighborCoord: ColumnCoordKey, neighborX: number, neighborZ: number) => {
    if (neighborX < 0 || neighborX >= width || neighborZ < 0 || neighborZ >= depth || !groundedColumns[neighborX][neighborZ]) return false;
    const currentBottom = minY.get(coord);
    const currentTop = maxY.get(coord);
    const neighborBottom = minY.get(neighborCoord);
    const neighborTop = maxY.get(neighborCoord);
    return currentBottom !== undefined &&
      currentTop !== undefined &&
      neighborBottom !== undefined &&
      neighborTop !== undefined &&
      currentBottom <= neighborTop &&
      neighborBottom <= currentTop;
  };

  for (const [coord, y] of sortedTopEntries) {
    const [x, z] = parseColumnCoordKey(coord);
    const currentBottom = minY.get(coord);
    if (currentBottom === undefined) continue;

    const northCoord = toColumnCoordKey(x, z - 1);
    const southCoord = toColumnCoordKey(x, z + 1);
    const westCoord = toColumnCoordKey(x - 1, z);
    const northY = maxY.get(northCoord);
    const southY = maxY.get(southCoord);

    const northStepCandidate = northY !== undefined && y === northY + 1;
    const southStepCandidate = southY !== undefined && y === southY + 1;
    const hasGroundedSouthNeighbor = hasGroundedNeighborConnection(coord, southCoord, x, z + 1);
    const hasGroundedWestNeighbor = hasGroundedNeighborConnection(coord, westCoord, x - 1, z);
    const needsStepSupport =
      !hasGroundedWestNeighbor && !hasGroundedSouthNeighbor &&
      (northStepCandidate || southStepCandidate);
    if (needsStepSupport) addCandidate(x, y - 1, z, FillerRole.StairStep);

    if (currentBottom === 0 || hasGroundedSouthNeighbor || hasGroundedWestNeighbor || needsStepSupport) {
      groundedColumns[x][z] = true;
    }
  }

  for (const block of blocks) {
    if (!isWaterBlock(block)) {
      const candidate = ensureCandidate(block.x, block.y - 1, block.z);
      if (candidate) {
        if (!candidate.roles.includes(FillerRole.SupportFragile)) candidate.roles.push(FillerRole.SupportFragile);
      }
    }
    if (!isWaterBlock(block)) continue;
    const waterPillar = waterRange.get(toColumnCoordKey(block.x, block.z));
    if (!waterPillar) continue;
    if (block.y !== waterPillar.minY && block.y !== waterPillar.maxY) continue;
    const addWaterSideCandidate = (x: number, y: number, z: number) => {
      const role = (maxColorY.get(toColumnCoordKey(x, z)) ?? -Infinity) > y
        ? FillerRole.SupportWaterSidesCovered
        : FillerRole.SupportWaterSides;
      addCandidate(x, y, z, role);
    };
    addWaterSideCandidate(block.x, block.y, block.z - 1);
    addWaterSideCandidate(block.x, block.y, block.z + 1);
    addWaterSideCandidate(block.x - 1, block.y, block.z);
    addWaterSideCandidate(block.x + 1, block.y, block.z);
    addWaterSideCandidate(block.x, block.y - 1, block.z);
  }

  const candidates = [...byCoord.values()];
  for (const [coord, range] of waterRange) {
    const [x, z] = parseColumnCoordKey(coord);
    const y = range.minY - 1;
    const belowKey = toShapeCoordKey(x, y, z);
    if (occupied.has(belowKey)) continue;
    candidates.push({ x, y, z, roles: [FillerRole.SupportWaterBase] });
  }
  return candidates;
}

function measureShapeBounds(blocks: ShapeBlock[], loweredWaterBlocks: ShapeBlock[] = [], width = MAP_SIZE): ShapeBounds {
  // Every column is part of the build, so that fillers beside the outermost content are too.
  const maxX = width - 1;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (const blockList of [blocks, loweredWaterBlocks]) {
    for (const block of blockList) {
      if (block.y < minY) minY = block.y;
      if (block.y > maxY) maxY = block.y;
      if (block.z < minZ) minZ = block.z;
      if (block.z > maxZ) maxZ = block.z;
    }
  }

  return {
    ...(maxX >= MAP_SIZE ? { maxX } : {}),
    minY: minY === Infinity ? 0 : minY,
    maxY: maxY === -Infinity ? 0 : maxY,
    minZ: minZ === Infinity ? 0 : minZ,
    maxZ: maxZ === -Infinity ? 0 : maxZ,
  };
}

function assertShapeBlockZRange(blocks: ShapeBlock[], depth: number): void {
  for (const block of blocks) {
    if (block.z < -1 || block.z >= depth) {
      throw new Error(`Generated shape block z out of range: (${block.x}, ${block.y}, ${block.z})`);
    }
  }
}

function buildShapePart(
  blocks: ShapeBlock[],
  extraFillerCandidates: FillerCandidate[] = [],
  includeDefaultFillerCandidates = true,
  supportFloorYs?: ReadonlySet<number>,
  loweredWaterBlocks: ShapeBlock[] = [],
  suppressedTransparentVsCollisionCount = 0,
  crubTechSupportUpperY?: number,
  depth = MAP_SIZE,
  width = MAP_SIZE,
): RawShapePart {
  assertShapeBlockZRange(blocks, depth);
  assertShapeBlockZRange(loweredWaterBlocks, depth);
  const bounds = measureShapeBounds(blocks, loweredWaterBlocks, width);
  const effectiveSupportFloorYs = supportFloorYs ?? new Set<number>([bounds.minY - 1]);
  const fillerCandidates = includeDefaultFillerCandidates
    ? [...buildFillerCandidates(blocks, loweredWaterBlocks), ...extraFillerCandidates]
    : extraFillerCandidates;
  if (crubTechSupportUpperY !== undefined) {
    applyCrubTechSupportRoles(fillerCandidates, blocks, loweredWaterBlocks, effectiveSupportFloorYs, crubTechSupportUpperY);
  }
  return {
    blocks,
    loweredWaterBlocks,
    fillerCandidates,
    bounds,
    supportFloorYs: effectiveSupportFloorYs,
    suppressedTransparentVsCollisionCount,
  };
}

function getCrubTechSupportRole(
  x: number,
  y: number,
  z: number,
  upperY: number,
  occupied: ReadonlySet<ShapeCoordKey>,
): FillerRole.SupportBreakable | FillerRole.SupportPushable {
  if (y < upperY) return FillerRole.SupportBreakable;
  if (y !== upperY) return FillerRole.SupportPushable;
  // The sweep extends down to support height along the north row.
  if (z < 0) return FillerRole.SupportBreakable;
  // Isolated moss below the sweep is ignored; a paired block must push into it.
  const pairX = (x & 1) === 0 ? x + 1 : x - 1;
  return occupied.has(toShapeCoordKey(pairX, y, z))
    ? FillerRole.SupportBreakable
    : FillerRole.SupportPushable;
}

function applyCrubTechSupportRoles(
  fillerCandidates: FillerCandidate[],
  blocks: ShapeBlock[],
  loweredWaterBlocks: ShapeBlock[],
  supportFloorYs: ReadonlySet<number>,
  upperY: number,
): void {
  const occupied = new Set<ShapeCoordKey>();
  for (const block of blocks) occupied.add(toShapeCoordKey(block.x, block.y, block.z));
  for (const block of loweredWaterBlocks) occupied.add(toShapeCoordKey(block.x, block.y, block.z));

  const supportCandidates = fillerCandidates.filter(candidate =>
    candidate.roles.includes(FillerRole.SupportAll) && !supportFloorYs.has(candidate.y),
  );
  for (const candidate of supportCandidates) {
    occupied.add(toShapeCoordKey(candidate.x, candidate.y, candidate.z));
  }
  for (const candidate of supportCandidates) {
    const role = getCrubTechSupportRole(candidate.x, candidate.y, candidate.z, upperY, occupied);
    if (!candidate.roles.includes(role)) candidate.roles.push(role);
  }
}

function getStepPhaseYOffset(
  colorGrid: ColorGrid,
  stepDirection: SuppressStepDirection,
  cache?: GridShapeCache,
  waterDrops?: WaterDrops,
): number {
  const belowPlatformWater = waterDrops !== undefined;
  const axisZSuppress = getSuppressStepAxis(stepDirection) === "z";
  const cacheKey = (belowPlatformWater ? 2 : 0) | (axisZSuppress ? 1 : 0);
  const cached = cache?.stepPhaseYOffsets.get(cacheKey);
  if (cached !== undefined) return cached;
  let yOffset = 1;
  for (let x = 0; x < MAP_SIZE; ++x) {
    for (let z = 0; z < MAP_SIZE; ++z) {
      const color = colorGrid[x][z];
      if (isTransparentColor(color)) continue;
      if (isWaterColor(color)) {
        if (belowPlatformWater) continue;
        // N/S can put two light-shade land pixels south of a reused water pillar.
        yOffset = Math.max(yOffset, getWaterDepth(color.shade, x, z) + (axisZSuppress ? 2 : 0));
        continue;
      }
      if (color.shade === Shade.Light) {
        if (axisZSuppress) yOffset = Math.max(yOffset, 2);
        continue;
      }
      if (color.shade === Shade.Dark) yOffset = Math.max(yOffset, axisZSuppress ? 3 : 2);
    }
  }
  if (cache) cache.stepPhaseYOffsets.set(cacheKey, yOffset);
  return yOffset;
}

function getMixedStepColumnHeights(colorGrid: ColorGrid, maxHeight: number, cache?: GridShapeCache, palette?: MixedStepPalette): Map<number, Uint8Array> {
  const key = palette ? `${maxHeight}:${palette.key}` : maxHeight;
  const cached = cache?.mixedStepColumnHeights?.get(key);
  if (cached) return cached;
  if (palette) {
    const result = getSupportedStepHeights(colorGrid, maxHeight, palette);
    if (cache) (cache.mixedStepColumnHeights ??= new Map()).set(key, result);
    return result;
  }
  const result = new Map<number, Uint8Array>();
  const states = maxHeight + 1;
  let previous = new Float64Array(states);
  let next = new Float64Array(states);
  const previousHeights = new Uint8Array(MAP_SIZE * states);
  const higherMinima = new Uint8Array(states);
  const operationWeight = MAP_SIZE * maxHeight + 1;
  for (let x = 0; x < MAP_SIZE; ++x) {
    const column = colorGrid[x];
    if (column.some(isWaterColor)) continue;
    if (!column.some(color => !isTransparentColor(color) && color.shade === Shade.Dark)) continue;
    // A matching color retained as a shader costs two operations over both phases;
    // replacing it with a filler costs four. Prefer fewer raised blocks on ties.
    previous.fill(Infinity);
    let baseline = 0;
    for (let z = 0; z < MAP_SIZE; ++z) {
      const color = column[z];
      const transparent = isTransparentColor(color);
      const canShare = z > 0 && !transparent && color.shade !== Shade.Light && !isTransparentColor(column[z - 1]);
      if (canShare && color.shade === Shade.Dark) baseline += 2 * operationWeight;
      next.fill(Infinity);
      // Suffix minima find a compatible higher north block in O(1), keeping the full search O(pixels * states).
      // Reuse these buffers for every column.
      let bestNorthHeight = maxHeight;
      for (let height = maxHeight; height >= 0; --height) {
        if (previous[height] <= previous[bestNorthHeight]) bestNorthHeight = height;
        higherMinima[height] = bestNorthHeight;
      }
      // Leave room above dark colors for their north shader, within the same cap.
      const limit = transparent ? 0 : maxHeight - (color.shade === Shade.Dark ? 1 : 0);
      for (let height = 0; height <= limit; ++height) {
        const index = z * states + height;
        if (z === 0) {
          next[height] = height;
          continue;
        }
        let northHeight = bestNorthHeight;
        let cost = previous[northHeight];
        if (canShare) {
          const matches = color.shade === Shade.Flat ? northHeight === height : northHeight > height;
          if (!matches) cost += 2 * operationWeight;
          const matchingHeight = color.shade === Shade.Flat ? height : higherMinima[height + 1];
          if (previous[matchingHeight] < cost || (previous[matchingHeight] === cost && matchingHeight < northHeight)) {
            northHeight = matchingHeight;
            cost = previous[matchingHeight];
          }
        }
        next[height] = cost + height;
        previousHeights[index] = northHeight;
      }
      const swap = previous;
      previous = next;
      next = swap;
    }
    let height = 0;
    for (let h = 1; h <= maxHeight; ++h) if (previous[h] < previous[height]) height = h;
    if (previous[height] >= baseline) continue;
    const heights = new Uint8Array(MAP_SIZE);
    for (let z = MAP_SIZE - 1; z >= 0; --z) {
      heights[z] = height;
      height = previousHeights[z * states + height];
    }
    result.set(x, heights);
  }
  if (cache) (cache.mixedStepColumnHeights ??= new Map()).set(maxHeight, result);
  return result;
}

function buildStepPhaseParts(
  colorGrid: ColorGrid,
  buildMode: StepwiseBuildMode,
  stepDirection: SuppressStepDirection,
  centerOut: boolean,
  mixSteps: boolean,
  mixedStepMaxHeight: number,
  waterDrops: WaterDrops | undefined,
  skipEmptySuppressSteps: boolean,
  cache?: GridShapeCache,
  mixedStepPalette?: MixedStepPalette,
  groundedStepColors?: readonly ColorRefKey[],
): StepPhasePartsBuildResult {
  const belowPlatformWater = waterDrops !== undefined;
  const specs = buildSuppressStepPhases(buildMode, stepDirection, centerOut);
  const steps: RawShapePart[] = [];
  let hasAnyEmptyPhase = false;
  const mixedColumnHeights = mixSteps && mixedStepMaxHeight && getSuppressStepAxis(stepDirection) === "x"
    ? getMixedStepColumnHeights(colorGrid, mixedStepMaxHeight, cache, mixedStepPalette)
    : undefined;
  let yOffset = getStepPhaseYOffset(colorGrid, stepDirection, cache, waterDrops);
  if (mixedColumnHeights) {
    for (const [x, heights] of mixedColumnHeights) {
      for (let z = 0; z < MAP_SIZE; ++z) {
        yOffset = Math.max(yOffset, heights[z] + (colorGrid[x][z].shade === Shade.Dark ? 2 : 1));
      }
    }
  }
  // Absent from most tiles, which then skip the extra planning.
  let grounded: GroundedPixels | undefined;
  if (groundedStepColors?.length) {
    const colors = new Set(groundedStepColors);
    for (let x = 0; x < MAP_SIZE; ++x) for (let z = 0; z < MAP_SIZE; ++z) {
      if (!colors.has(getColorRefKey(colorGrid[x][z]))) continue;
      grounded ??= { cells: new Map(), rows: new Set() };
      const cells = grounded.cells.get(x);
      if (cells) cells.push(z);
      else grounded.cells.set(x, [z]);
      grounded.rows.add(z);
    }
  }
  const previewWaterBlocks = belowPlatformWater
    ? buildBelowPlatformWaterPreviewBlocks(colorGrid, 0, waterDrops)
    : [];

  if (previewWaterBlocks.length > 0) {
    steps.push(buildShapePart([], [], true, new Set<number>(), previewWaterBlocks));
  }

  // When empty suppress phases are skipped, later phases must reuse the next packed Y slot.
  let outputStepIndex = steps.length;
  for (let stepIndex = 0; stepIndex < specs.length; ++stepIndex) {
    const baseY = outputStepIndex * yOffset;
    const { blocks, loweredWaterBlocks } = buildStepPhaseBlocks(
      colorGrid,
      specs[stepIndex],
      baseY,
      mixSteps ? specs[stepIndex - 1] : undefined,
      mixSteps ? specs[stepIndex + 1] : undefined,
      mixSteps,
      waterDrops,
      mixedColumnHeights,
      mixedStepPalette,
      grounded,
    );
    const part = buildShapePart(blocks, [], true, new Set<number>([baseY - 1]), loweredWaterBlocks);
    const isEmptyPart = part.blocks.length === 0 && part.loweredWaterBlocks.length === 0 && part.fillerCandidates.length === 0;
    // An empty strip may still need a map update after removing the previous phase's shaders.
    const needsClearUpdate = centerOut && isEmptyPart && steps.at(-1)?.blocks.some(block =>
      block.z >= 0 && block.z < MAP_SIZE && specs[stepIndex].includeAt(block.x, block.z),
    );
    if (isEmptyPart) hasAnyEmptyPhase = true;
    if (skipEmptySuppressSteps && isEmptyPart && !needsClearUpdate) {
      continue;
    }
    part.suppressStepIndex = stepIndex;
    steps.push(part);
    outputStepIndex += 1;
  }

  return {
    parts: steps,
    hasAnyEmptyPhase,
  };
}

function finalizeShapePart(part: RawShapePart): ShapePart {
  const cells = new Map<ShapeCoordKey, ShapeCell>();
  // Share repeated palette colors instead of cloning a color object for every block.
  const colorCells = new Map<ShadedColorRef, ShapeColorRef>();
  const getColorCell = (color: ShadedColorRef & ShapeColorRef): ShapeColorRef => {
    let cell = colorCells.get(color);
    if (!cell) {
      cell = { id: color.id, isCustom: color.isCustom };
      if (color.fillerRole) cell.fillerRole = color.fillerRole;
      colorCells.set(color, cell);
    }
    return cell;
  };
  for (const block of part.blocks) {
    const key = toShapeCoordKey(block.x, block.y, block.z);
    cells.set(
      key,
      block.ref.kind === "color"
        ? getColorCell(block.ref.color)
        : [block.ref.role],
    );
  }
  for (const block of part.loweredWaterBlocks) {
    if (block.ref.kind !== "color") continue;
    const key = toShapeCoordKey(block.x, block.y, block.z);
    cells.set(key, getColorCell(block.ref.color));
  }
  for (const candidate of part.fillerCandidates) {
    const key = toShapeCoordKey(candidate.x, candidate.y, candidate.z);
    const existing = cells.get(key);
    if (!existing) {
      cells.set(key, [...candidate.roles]);
      continue;
    }
    if (!Array.isArray(existing)) continue;
    for (const role of candidate.roles) {
      if (!existing.includes(role)) existing.push(role);
    }
  }
  // Once no more roles are added, equal sets of roles share one array, as the colors do: a tile has thousands of filler
  // cells and a dozen distinct sets, and an array for each is half of what the tile takes to hold and to copy.
  const roleCells = new Map<string, FillerRole[]>();
  for (const [key, cell] of cells) {
    if (!Array.isArray(cell)) continue;
    const roles = cell.length === 1 ? cell[0] : cell.join();
    const shared = roleCells.get(roles);
    if (shared) cells.set(key, shared);
    else roleCells.set(roles, cell);
  }
  return {
    ...(part.suppressStepIndex === undefined ? {} : { suppressStepIndex: part.suppressStepIndex }),
    cells,
    bounds: part.bounds,
    supportFloorYs: part.supportFloorYs,
  };
}

type ShapeOptions = {
  environmentalPalette?: ReturnType<typeof getEnvironmentalSettings>["palette"];
  buildMode: InternalBuildMode;
  layerGap?: number;
  mixSteps?: boolean;
  mixedStepMaxHeight?: number;
  stepDirection?: SuppressStepDirection;
  centerOut?: boolean;
  paletteSeed?: number;
  partyMinHeight?: boolean;
  waterDrops?: WaterDrops;
  topAlignedWater?: boolean;
  enableWaterConvenience?: boolean;
  buildAtWorldMinY?: boolean;
  skipEmptySuppressSteps?: boolean;
  useCrubTech?: boolean;
  includeTransparentBlocks?: boolean;
  transparentPlacementMode?: BuildMode;
  suppress2LayerLatePairY?: number;
  mixedStepPalette?: MixedStepPalette;
  groundedStepColors?: readonly ColorRefKey[];
  stepSpacing?: SuppressStepSpacing;
};

function getShapeCacheKeyId({
  buildMode, layerGap = 0, mixSteps = false, mixedStepMaxHeight = 0, mixedStepPalette, groundedStepColors,
  stepDirection = SuppressStepDirection.EastToWest, centerOut = false, paletteSeed = 0, partyMinHeight = false,
  waterDrops, topAlignedWater = false, enableWaterConvenience = true, buildAtWorldMinY = false,
  skipEmptySuppressSteps = true, useCrubTech = false, includeTransparentBlocks = false,
  transparentPlacementMode = buildMode, suppress2LayerLatePairY = layerGap + 1,
}: ShapeOptions): ShapeCacheKeyId {
  const mixedStepHeightKey = mixedStepPalette ? `${mixedStepMaxHeight}:${mixedStepPalette.key}` : mixedStepMaxHeight;
  let id: string = buildMode;
  if (buildModeUsesLayerGap(buildMode)) id += `|gap:${layerGap}`;
  if (isSuppressStepsBuildMode(buildMode)) id += `|dir:${stepDirection}`;
  if (isSuppressStepsBuildMode(buildMode) && centerOut) id += "|center:1";
  if (isSuppressStepsBuildMode(buildMode) && mixSteps) id += "|mixsteps:1";
  if (isSuppressStepsBuildMode(buildMode) && mixSteps && mixedStepHeightKey) id += `|stepheight:${mixedStepHeightKey}`;
  if (isSuppressStepsBuildMode(buildMode) && groundedStepColors) id += `|grounded:${groundedStepColors}`;
  if (isSuppressStepsBuildMode(buildMode)) id += `|skipempty:${skipEmptySuppressSteps ? 1 : 0}`;
  if (useCrubTech && buildModeUsesLayerGap(buildMode)) id += "|crubtech:1";
  if (buildMode === BuildMode.Suppress2LayerLatePairs) id += `|latepairy:${suppress2LayerLatePairY}`;
  if (buildMode === BuildMode.StaircaseParty && partyMinHeight) id += "|minheight:1";
  if (buildModeUsesPaletteSeed(buildMode)) id += `|seed:${paletteSeed}`;
  if (waterDrops) id += `|waterdrop:${waterDrops[Shade.Light]},${waterDrops[Shade.Flat]},${waterDrops[Shade.Dark]}`;
  else if (topAlignedWater && isStaircaseBuildMode(buildMode)) id += "|watertop:1";
  if (buildAtWorldMinY) id += "|world-min-y:1";
  if (includeTransparentBlocks && isStaircaseBuildMode(buildMode)) id += "|id0:1";
  if (includeTransparentBlocks && transparentPlacementMode !== buildMode) id += `|id0mode:${transparentPlacementMode}`;
  if (isStaircaseBuildMode(buildMode) && buildMode !== BuildMode.StaircaseParty && !waterDrops && !topAlignedWater)
    id += `|waterconv:${enableWaterConvenience ? 1 : 0}`;
  return id as ShapeCacheKeyId;
}

function getCachedRawParts(cache: GridShapeCache, keyId: ShapeCacheKeyId, build: () => RawShapePart[]): RawShapePart[] {
  const cached = cache.rawParts.get(keyId);
  if (cached) return cached;
  const parts = build();
  cache.rawParts.set(keyId, parts);
  return parts;
}

function getStaircaseBaseCacheKey(excludeWater: boolean, topAlignedWater: boolean): number {
  return excludeWater ? 2 : topAlignedWater ? 1 : 0;
}

function getCachedStaircaseBaseBlocks(
  colorGrid: ColorGrid,
  cache: GridShapeCache,
  excludeWater: boolean,
  topAlignedWater: boolean,
): ShapeBlock[] {
  const cacheKey = getStaircaseBaseCacheKey(excludeWater, topAlignedWater);
  const cached = cache.staircaseBaseBlocks.get(cacheKey);
  if (cached) return cached;
  const blocks = buildStaircaseBlocks(colorGrid, excludeWater, topAlignedWater);
  cache.staircaseBaseBlocks.set(cacheKey, blocks);
  return blocks;
}

function getStaircaseVariantCacheKey(
  buildMode: StaircaseInternalBuildMode,
  paletteSeed: number,
  excludeWater: boolean,
  topAlignedWater: boolean,
  partyMinHeight: boolean,
  raiseForWorldMinY: boolean,
): string {
  return [
    getStaircaseBaseCacheKey(excludeWater, topAlignedWater),
    buildMode,
    buildModeUsesPaletteSeed(buildMode) ? paletteSeed : 0,
    buildMode === BuildMode.StaircaseParty && partyMinHeight ? 1 : 0,
    raiseForWorldMinY ? 1 : 0,
  ].join("|");
}

function getCachedStaircaseVariantBlocks(
  colorGrid: ColorGrid,
  cache: GridShapeCache,
  buildMode: StaircaseInternalBuildMode,
  paletteSeed: number,
  waterDrops?: WaterDrops,
  topAlignedWater = false,
  partyMinHeight = false,
  // Group only: raise before grouping, so that neighbors follow.
  raiseForWorldMinY = false,
): ShapeBlock[] {
  const excludeWater = waterDrops !== undefined;
  const key = getStaircaseVariantCacheKey(buildMode, paletteSeed, excludeWater, topAlignedWater, partyMinHeight, raiseForWorldMinY);
  const cached = cache.staircaseVariantBlocks.get(key);
  if (cached) return cached;

  const baseBlocks = buildMode === BuildMode.StaircaseGroup
    ? getCachedStaircaseVariantBlocks(colorGrid, cache, BuildMode.StaircaseValley, paletteSeed, waterDrops, topAlignedWater)
    : getCachedStaircaseBaseBlocks(colorGrid, cache, excludeWater, topAlignedWater);
  // Northline leaves the base untouched; per-shape changes operate on a separate clone.
  const blocks = buildMode === BuildMode.StaircaseNorthline ? baseBlocks : cloneShapeBlocks(baseBlocks);
  switch (buildMode) {
    case BuildMode.InclineUp:
    case BuildMode.InclineDown:
      throw new Error(`Unexpected incline mode in getCachedStaircaseVariantBlocks: ${buildMode}`);
    case BuildMode.StaircaseNorthline:
      break;
    case BuildMode.StaircaseSouthline:
      break;
    case BuildMode.StaircaseClassic:
      break;
    case BuildMode.StaircaseValley:
      applyStaircaseVariantValley(blocks, colorGrid, cache, excludeWater);
      break;
    case BuildMode.StaircaseGroup:
      if (raiseForWorldMinY) for (const block of planWorldMinY(blocks)?.raised ?? []) ++block.y;
      applyStaircaseVariantGroupPostProcess(blocks, colorGrid, cache, excludeWater);
      break;
    case BuildMode.StaircaseParty:
      applyStaircaseVariantParty(blocks, colorGrid, paletteSeed, cache, excludeWater, partyMinHeight);
      break;
    default:
      assertUnhandledBuildMode(buildMode, "getCachedStaircaseVariantBlocks");
  }

  cache.staircaseVariantBlocks.set(key, blocks);
  return blocks;
}

// Each pixel's height above the lowest one, once the given blocks are raised by one.
function getRaisedPixelHeights(blocks: readonly ShapeBlock[], raised: ReadonlySet<ShapeBlock>): Map<ColumnCoordKey, number> {
  const pixels = blocks.filter(({ ref }) => ref.kind === "color" && !ref.color.fillerRole);
  const getY = (pixel: ShapeBlock) => pixel.y + Number(raised.has(pixel));
  const minY = pixels.reduce((lowest, pixel) => Math.min(lowest, getY(pixel)), Infinity);
  return new Map(pixels.map(pixel => [toColumnCoordKey(pixel.x, pixel.z), getY(pixel) - minY]));
}

function getCachedStaircaseParts(
  colorGrid: ColorGrid,
  cache: GridShapeCache,
  buildMode: StaircaseInternalBuildMode,
  paletteSeed: number,
  waterDrops?: WaterDrops,
  topAlignedWater = false,
  enableWaterConvenience = true,
  buildAtWorldMinY = false,
  includeTransparentBlocks = false,
  transparentPlacementMode: TransparentPlacementBuildMode = buildMode,
  partyMinHeight = false,
): RawShapePart[] {
  const belowPlatformWater = waterDrops !== undefined;
  const sourceBuildMode =
    buildMode === BuildMode.StaircaseSouthline || buildMode === BuildMode.StaircaseClassic
      ? BuildMode.StaircaseNorthline
      : buildMode;
  const keyId = getShapeCacheKeyId({
    buildMode, paletteSeed, waterDrops, topAlignedWater, enableWaterConvenience,
    buildAtWorldMinY, includeTransparentBlocks, transparentPlacementMode, partyMinHeight,
  });
  return getCachedRawParts(cache, keyId, () => {
    if (buildMode === BuildMode.InclineUp || buildMode === BuildMode.InclineDown) {
      const blocks = buildInclineBlocks(colorGrid, buildMode, includeTransparentBlocks);
      return [buildShapePart(blocks, [], true, undefined, [], 0, undefined, colorGrid[0].length, colorGrid.length)];
    }

    // Party keeps its heights free, and water below a platform is the lowest part of a build.
    const usesWorldMinY = !belowPlatformWater && buildMode !== BuildMode.StaircaseParty;
    const getVariant = (mode: StaircaseInternalBuildMode, raise = false) =>
      getCachedStaircaseVariantBlocks(colorGrid, cache, mode, paletteSeed, waterDrops, topAlignedWater, partyMinHeight, raise);
    const groupRaises = usesWorldMinY && buildMode === BuildMode.StaircaseGroup && !!planWorldMinY(getVariant(BuildMode.StaircaseValley))?.raised.size;
    let blocks = cloneShapeBlocks(getVariant(sourceBuildMode, groupRaises && buildAtWorldMinY));
    const waterConvenienceFillerCandidates =
      belowPlatformWater || sourceBuildMode === BuildMode.StaircaseParty || topAlignedWater || !enableWaterConvenience
        ? []
        : addStaircaseWaterConvenienceFillers(blocks, colorGrid, cache);

    if (buildMode === BuildMode.StaircaseSouthline) {
      const southlineOffsets = getStaircaseSouthlineColumnOffsets(blocks, topAlignedWater);
      applyColumnYOffsets(blocks, southlineOffsets);
      applyColumnYOffsets(waterConvenienceFillerCandidates, southlineOffsets);
    } else if (buildMode === BuildMode.StaircaseClassic) {
      const classicOffsets = getStaircaseClassicColumnOffsets(blocks);
      applyColumnYOffsets(blocks, classicOffsets);
      applyColumnYOffsets(waterConvenienceFillerCandidates, classicOffsets);
    }

    const plan = usesWorldMinY ? planWorldMinY(blocks) : undefined;
    const atWorldMinY = buildAtWorldMinY && !!plan;
    let regroupsAtWorldMinY = false;
    let worldMinY: GeneratedShape["worldMinY"] = plan === null ? { blocked: true }
      : plan && { saves: plan.fillers.some(filler => filler.z >= 0), raises: plan.raised.size > 0 || groupRaises };
    if (plan && atWorldMinY) {
      const raisedColumns = new Set<number>();
      for (const block of plan.raised) {
        ++block.y;
        raisedColumns.add(toColumnCoordKey(block.x, block.z));
      }
      for (const candidate of waterConvenienceFillerCandidates) if (raisedColumns.has(toColumnCoordKey(candidate.x, candidate.z))) ++candidate.y;
      const saved = new Set(plan.fillers);
      blocks = blocks.filter(block => !saved.has(block));
    } else if (groupRaises && !buildAtWorldMinY) {
      // Grouping after the raise decides what building there gains.
      worldMinY = getCachedStaircaseParts(colorGrid, cache, buildMode, paletteSeed, waterDrops, topAlignedWater, enableWaterConvenience, true,
        includeTransparentBlocks, transparentPlacementMode, partyMinHeight)[0].worldMinY;
      // Any other mode with these blocks only raises them there. Regrouping can build something else, or build where that cannot.
      const regrouped = getVariant(buildMode, true), regroupedPlan = planWorldMinY(regrouped);
      if (regroupedPlan) {
        const heights = getRaisedPixelHeights(regrouped, regroupedPlan.raised), raisedHeights = plan && getRaisedPixelHeights(blocks, plan.raised);
        regroupsAtWorldMinY = !raisedHeights || [...heights].some(([column, height]) => raisedHeights.get(column) !== height);
      }
    }

    if (belowPlatformWater) {
      const { loweredWaterBlocks, supportFloorYs } = buildBelowPlatformWaterBlocks(blocks, colorGrid, waterDrops);
      let suppressedTransparentVsCollisionCount = 0;
      if (includeTransparentBlocks) {
        const transparentResult = buildTransparentStaircaseBlocks(
          colorGrid,
          blocks,
          transparentPlacementMode,
          paletteSeed,
          loweredWaterBlocks,
        );
        for (const block of transparentResult.blocks) blocks.push(block);
        suppressedTransparentVsCollisionCount = transparentResult.suppressedTransparentVsCollisionCount;
      }
      return [buildShapePart(blocks, [], true, supportFloorYs, loweredWaterBlocks, suppressedTransparentVsCollisionCount, undefined, colorGrid[0].length, colorGrid.length)];
    }
    let suppressedTransparentVsCollisionCount = 0;
    if (includeTransparentBlocks) {
      const transparentResult = buildTransparentStaircaseBlocks(colorGrid, blocks, transparentPlacementMode, paletteSeed);
      for (const block of transparentResult.blocks) blocks.push(block);
      suppressedTransparentVsCollisionCount = transparentResult.suppressedTransparentVsCollisionCount;
    }
    return [{
      ...buildShapePart(blocks, waterConvenienceFillerCandidates, true, undefined, [], suppressedTransparentVsCollisionCount, undefined, colorGrid[0].length, colorGrid.length),
      worldMinY: worldMinY && Object.values(worldMinY).some(Boolean) ? worldMinY : undefined,
      atWorldMinY,
      regroupsAtWorldMinY,
    }];
  });
}

function getCachedSuppressSplitParts(
  colorGrid: ColorGrid,
  cache: GridShapeCache,
  buildMode: BuildMode.SuppressSplitRow | BuildMode.SuppressSplitChecker,
  waterDrops?: WaterDrops,
): RawShapePart[] {
  const keyId = getShapeCacheKeyId({ buildMode, waterDrops });
  return getCachedRawParts(cache, keyId, () =>
      buildMode === BuildMode.SuppressSplitRow
        ? buildSuppressSplitRowBlockSets(colorGrid, waterDrops).map(({ blocks, loweredWaterBlocks }) => buildShapePart(blocks, [], true, new Set<number>([-1]), loweredWaterBlocks))
        : buildSuppressSplitCheckerBlockSets(colorGrid, waterDrops).map(({ blocks, loweredWaterBlocks }) => buildShapePart(blocks, [], true, new Set<number>([-1]), loweredWaterBlocks)),
  );
}

function getCachedSuppressStepParts(
  colorGrid: ColorGrid,
  cache: GridShapeCache,
  buildMode: StepwiseBuildMode,
  stepDirection: SuppressStepDirection,
  centerOut: boolean,
  mixSteps: boolean,
  mixedStepMaxHeight: number,
  skipEmptySuppressSteps: boolean,
  waterDrops?: WaterDrops,
  mixedStepPalette?: MixedStepPalette,
  groundedStepColors?: readonly ColorRefKey[],
): RawShapePart[] {
  const keyOptions = { buildMode, mixSteps, mixedStepMaxHeight, mixedStepPalette, groundedStepColors, stepDirection, centerOut, waterDrops, skipEmptySuppressSteps };
  const keyId = getShapeCacheKeyId(keyOptions);
  const cached = cache.rawParts.get(keyId);
  if (cached) return cached;

  const rawPartsBuild = buildStepPhaseParts(colorGrid, buildMode, stepDirection, centerOut, mixSteps, mixedStepMaxHeight, waterDrops, skipEmptySuppressSteps, cache, mixedStepPalette, groundedStepColors);
  cache.rawParts.set(keyId, rawPartsBuild.parts);
  if (!rawPartsBuild.hasAnyEmptyPhase) {
    const alternateKeyId = getShapeCacheKeyId({ ...keyOptions, skipEmptySuppressSteps: !skipEmptySuppressSteps });
    cache.rawParts.set(alternateKeyId, rawPartsBuild.parts);
  }
  return rawPartsBuild.parts;
}

function getCachedSuppress2LayerParts(
  colorGrid: ColorGrid,
  cache: GridShapeCache,
  layerGap: number,
  buildMode: TwoLayerSuppressBuildMode,
  suppress2LayerLatePairY: number,
  useCrubTech: boolean,
  waterDrops?: WaterDrops,
): RawShapePart[] {
  const keyId = getShapeCacheKeyId({ buildMode, layerGap, waterDrops, useCrubTech, suppress2LayerLatePairY });
  return getCachedRawParts(cache, keyId, () => {
    const { blocks, loweredWaterBlocks, supportFloorYs } = buildSuppressDualLayerBlocks(
      colorGrid,
      layerGap,
      suppress2LayerLatePairY,
      buildMode,
      useCrubTech,
      waterDrops,
    );
    return [buildShapePart(blocks, [], true, supportFloorYs, loweredWaterBlocks, 0, useCrubTech ? Math.max(1, layerGap) : undefined)];
  });
}

function buildRawShapeParts(
  colorGrid: ColorGrid,
  cache: GridShapeCache,
  {
    buildMode, layerGap = 0, mixSteps = false, mixedStepMaxHeight = 0, mixedStepPalette, groundedStepColors,
    stepDirection = SuppressStepDirection.EastToWest, centerOut = false, paletteSeed = 0, partyMinHeight = false,
    waterDrops, topAlignedWater = false, enableWaterConvenience = true, buildAtWorldMinY = false,
    skipEmptySuppressSteps = true, useCrubTech = false, includeTransparentBlocks = false,
    transparentPlacementMode = buildMode, suppress2LayerLatePairY = layerGap + 1,
  }: ShapeOptions,
): RawShapePart[] {
  switch (buildMode) {
    case BuildMode.SuppressSplitRow:
      return getCachedSuppressSplitParts(colorGrid, cache, BuildMode.SuppressSplitRow, waterDrops);
    case BuildMode.SuppressSplitChecker:
      return getCachedSuppressSplitParts(colorGrid, cache, BuildMode.SuppressSplitChecker, waterDrops);
    case BuildMode.SuppressStepPairs:
      return getCachedSuppressStepParts(colorGrid, cache, BuildMode.SuppressStepPairs, stepDirection, centerOut, mixSteps, mixedStepMaxHeight, skipEmptySuppressSteps, waterDrops, mixedStepPalette, groundedStepColors);
    case BuildMode.SuppressStepChecker:
      return getCachedSuppressStepParts(colorGrid, cache, BuildMode.SuppressStepChecker, stepDirection, centerOut, mixSteps, mixedStepMaxHeight, skipEmptySuppressSteps, waterDrops, mixedStepPalette, groundedStepColors);
    case BuildMode.Suppress2LayerLateFillers:
      return getCachedSuppress2LayerParts(
        colorGrid,
        cache,
        layerGap,
        BuildMode.Suppress2LayerLateFillers,
        suppress2LayerLatePairY,
        useCrubTech,
        waterDrops,
      );
    case BuildMode.Suppress2LayerLatePairs:
      return getCachedSuppress2LayerParts(
        colorGrid,
        cache,
        layerGap,
        BuildMode.Suppress2LayerLatePairs,
        suppress2LayerLatePairY,
        useCrubTech,
        waterDrops,
      );
    default: {
      return getCachedStaircaseParts(
        colorGrid,
        cache,
        buildMode,
        paletteSeed,
        waterDrops,
        topAlignedWater,
        enableWaterConvenience,
        buildAtWorldMinY,
        includeTransparentBlocks,
        transparentPlacementMode as TransparentPlacementBuildMode,
        partyMinHeight,
      );
    }
  }
}

function addEnvironmentalBlocks(part: RawShapePart, palette: NonNullable<ReturnType<typeof getEnvironmentalSettings>["palette"]>): RawShapePart {
  const additions = new Map<ShapeCoordKey, ShapeBlock>();
  let needsCollisionCheck = false;
  for (const block of part.blocks) {
    if (block.ref.kind !== "color" || block.ref.color.fillerRole) continue;
    const role = palette.roles[getColorRefKey(block.ref.color)];
    if (!role) continue;
    const y = block.y + (role === FillerRole.GrowthCover ? 1 : -1);
    const coord = toShapeCoordKey(block.x, y, block.z);
    if (!additions.has(coord)) additions.set(coord, makeFillerBlock(block.x, y, block.z, role));
    if (y >= part.bounds.minY && y <= part.bounds.maxY) needsCollisionCheck = true;
  }
  // An empty phase or placements wholly outside its height range need no collision scan.
  if (!additions.size) return part;
  if (needsCollisionCheck) {
    for (const blocks of [part.blocks, part.loweredWaterBlocks]) for (const block of blocks) {
      additions.delete(toShapeCoordKey(block.x, block.y, block.z));
    }
    if (!additions.size) return part;
  }
  const blocks = part.blocks.concat([...additions.values()]);
  // Original X/Z bounds already include each source column. Only Y can grow.
  if (![...part.supportFloorYs].some(y => y >= part.bounds.minY && y <= part.bounds.maxY)) {
    let { minY, maxY } = part.bounds;
    for (const block of additions.values()) if (!part.supportFloorYs.has(block.y)) {
      minY = Math.min(minY, block.y);
      maxY = Math.max(maxY, block.y);
    }
    return { ...part, blocks, bounds: { ...part.bounds, minY, maxY } };
  }
  return {
    ...part, blocks,
    // Assumed platforms are not part of the printing height, just as for ordinary supports.
    bounds: measureShapeBounds(blocks.filter(block => !part.supportFloorYs.has(block.y)), part.loweredWaterBlocks, (part.bounds.maxX ?? MAP_SIZE - 1) + 1),
  };
}

// Nothing can be placed or assumed below the world's lowest Y.
function removeFloor(part: RawShapePart): RawShapePart {
  const aboveFloor = <T extends { y: number }>(entries: T[]) => entries.filter(entry => !part.supportFloorYs.has(entry.y));
  return { ...part, blocks: aboveFloor(part.blocks), fillerCandidates: aboveFloor(part.fillerCandidates), supportFloorYs: NO_SUPPORT_FLOORS };
}

function spaceSuppressStepParts(parts: RawShapePart[], { minimum, uniform, keepExtras }: SuppressStepSpacing, environmental = false): RawShapePart[] {
  const phases = parts.filter(part => part.suppressStepIndex !== undefined).map(part => {
    const floor = Math.min(...part.supportFloorYs) + 1;
    const hasBlocks = part.blocks.length > 0 || part.loweredWaterBlocks.length > 0;
    return {
      floor,
      bottom: hasBlocks ? Math.min(0, part.bounds.minY - floor) : 0,
      height: hasBlocks ? Math.max(1, part.bounds.maxY - floor + 1) : 1,
    };
  });
  if (!phases.length) return parts;
  const originalOffset = phases.length > 1 ? phases[1].floor - phases[0].floor : phases[0].floor || phases[0].height;
  const uniformOffset = Math.max(minimum, originalOffset, environmental ? Math.max(...phases.map(phase => phase.height)) - Math.min(...phases.map(phase => phase.bottom)) : 0);
  if (uniform && uniformOffset === originalOffset) return parts;
  // Barriers must reach the same clearance ceiling in every phase, including empty ones.
  const clearanceHeight = keepExtras ? Math.max(...phases.map(phase => phase.height)) : 1;
  let index = 0;
  let floor = 0;
  return parts.map(part => {
    // The initial below-platform water reference is not a movable build phase.
    if (part.suppressStepIndex === undefined) return part;
    const phase = phases[index];
    if (uniform) floor = phase.floor / originalOffset * uniformOffset;
    else if (index === 0) floor = phase.floor ? Math.max(minimum, phase.floor) : 0;
    else floor += Math.max(minimum, Math.max(phases[index - 1].height, clearanceHeight) - phase.bottom);
    ++index;
    const shift = floor - phase.floor;
    // Reject oversized spacing before packed coordinates could wrap into another column.
    for (const y of [floor + phase.bottom - 1, floor + Math.max(phase.height, clearanceHeight) - 1]) {
      if (!Number.isSafeInteger(y) || parseShapeCoordKey(toShapeCoordKey(0, y, 0))[1] !== y) {
        throw new RangeError("Suppression steps exceed the supported schematic height. Reduce the minimum step Y offset.");
      }
    }
    if (shift === 0) return part;
    return {
      ...part,
      blocks: part.blocks.map(block => ({ ...block, y: block.y + shift })),
      loweredWaterBlocks: part.loweredWaterBlocks.map(block => ({ ...block, y: block.y + shift })),
      fillerCandidates: part.fillerCandidates.map(candidate => ({ ...candidate, y: candidate.y + shift })),
      supportFloorYs: new Set([...part.supportFloorYs].map(y => y + shift)),
      bounds: { ...part.bounds, minY: part.bounds.minY + shift, maxY: part.bounds.maxY + shift },
    };
  });
}

function getGeneratedShape(
  colorGrid: ColorGrid,
  options: ShapeOptions,
): CachedGeneratedShape {
  const { buildMode, stepDirection = SuppressStepDirection.EastToWest, centerOut = false, stepSpacing, environmentalPalette } = options;
  const cache = getGridShapeCache(colorGrid);
  let cacheKeyId = getShapeCacheKeyId(options);
  if (stepSpacing) cacheKeyId = `${cacheKeyId}|spacing:${stepSpacing.minimum}:${stepSpacing.uniform ? 1 : 0}:${!stepSpacing.uniform && stepSpacing.keepExtras ? 1 : 0}` as ShapeCacheKeyId;
  if (environmentalPalette) cacheKeyId = `${cacheKeyId}|environment:${environmentalPalette.key}` as ShapeCacheKeyId;
  const cached = cache.shapes.get(cacheKeyId);
  if (cached) return cached;

  const rawParts = buildRawShapeParts(colorGrid, cache, options);
  const environmentalParts = (environmentalPalette ? rawParts.map(part => addEnvironmentalBlocks(part, environmentalPalette)) : rawParts)
    .map(part => part.atWorldMinY ? removeFloor(part) : part);
  const parts = (stepSpacing ? spaceSuppressStepParts(environmentalParts, stepSpacing, !!environmentalPalette) : environmentalParts).map(finalizeShapePart);
  const splitExportNames =
    buildMode === BuildMode.SuppressSplitRow
      ? ["odd_rows", "even_rows"] as [string, string]
      : buildMode === BuildMode.SuppressSplitChecker
        ? ["dominant", "recessive"] as [string, string]
        : null;
  const shape: GeneratedShape = {
    parts,
    ...(buildMode === BuildMode.SuppressStepPairs || buildMode === BuildMode.SuppressStepChecker
      ? { suppressStepLayout: { buildMode, direction: stepDirection, centerOut } } : {}),
    partType:
      buildMode === BuildMode.SuppressStepPairs || buildMode === BuildMode.SuppressStepChecker
        ? ShapePartType.SuppressStepPhases
        : ShapePartType.SingleColumn,
    splitExportNames,
    ...(rawParts[0]?.worldMinY ? { worldMinY: rawParts[0].worldMinY } : {}),
    ...(rawParts[0]?.regroupsAtWorldMinY ? { regroupsAtWorldMinY: true } : {}),
    ...(rawParts[0]?.atWorldMinY ? { atWorldMinY: true } : {}),
    suppressedTransparentVsCollisionCount: rawParts.reduce(
      (sum, part) => sum + part.suppressedTransparentVsCollisionCount,
      0,
    ),
  };
  const generatedShape = { shape };
  cache.shapes.set(cacheKeyId, generatedShape);
  return generatedShape;
}

// Callers:
// - src/lib/tileGeometry.ts
export function generateShapeMap(
  colorGrid: ColorGrid,
  allSameShade: Shade | undefined,
  hasWater: boolean,
  hasTransparency: boolean,
  requiresTwoLayerLateShading: boolean,
  options: {
    environmentalPalette?: ReturnType<typeof getEnvironmentalSettings>["palette"];
    layerGap: number;
    mixSteps?: boolean;
    suppressCenterOut?: boolean;
    mixedStepMaxHeight?: number;
    mixedStepPalette?: MixedStepPalette;
    // From getGroundedStepColors(): colors that N/S step reuse must not lift.
    groundedStepColors?: readonly ColorRefKey[];
    paletteSeed?: number;
    partyMinHeight?: boolean;
    waterSetting?: StaircaseWaterSetting;
    enableWaterConvenience?: boolean;
    buildAtWorldMinY?: boolean;
    skipEmptySuppressSteps?: boolean;
    minSuppressStepOffset?: number;
    uniformSuppressStepSpacing?: boolean;
    keepSuppressExtras?: boolean;
    suppress2LayerLatePairY?: number;
    useCrubTech?: boolean;
    includeTransparentBlocks?: boolean;
    collapseStaircaseModes?: boolean;
    includeFlatNorthline?: boolean;
    selectedMode?: BuildMode | null;
    compareModes?: readonly BuildMode[];
    signatures?: Partial<Record<BuildMode, string>>;
    selectedStepDirection: SuppressStepDirection;
  },
): Partial<Record<BuildMode, GeneratedShape>> {
  const width = colorGrid.length, depth = colorGrid[0]?.length ?? 0;
  if (width < 1 || depth < 1 || width > 4096 || depth > 4096 || colorGrid.some(column => column.length !== depth)) {
    throw new RangeError("Expected a rectangular color grid, at most 4096 blocks per side");
  }
  if (options.selectedMode && isSuppressBuildMode(options.selectedMode) && (width !== MAP_SIZE || depth !== MAP_SIZE)) {
    throw new RangeError("Suppression requires a single 128x128 tile");
  }
  const mixSteps = options.mixSteps ?? false;
  const mixedStepMaxHeight = options.mixedStepMaxHeight ?? 0;
  if (!Number.isInteger(mixedStepMaxHeight) || mixedStepMaxHeight < 0 || mixedStepMaxHeight > 10) {
    throw new RangeError("Mixed-step height must be an integer from 0 to 10");
  }
  const stepDirection = options.selectedStepDirection;
  const mixedStepPalette = mixSteps && mixedStepMaxHeight > 0 && getSuppressStepAxis(stepDirection) === "x"
    ? options.mixedStepPalette : undefined;
  const groundedStepColors = mixSteps && getSuppressStepAxis(stepDirection) === "z" && options.groundedStepColors?.length
    ? options.groundedStepColors : undefined;
  const paletteSeed = options.paletteSeed ?? 0;
  const waterDrops = options.waterSetting?.kind === "below-platform" ? options.waterSetting.drops : undefined;
  const topAlignedWater = options.waterSetting?.kind === "top-aligned";
  const enableWaterConvenience = hasWater && !options.waterSetting && (options.enableWaterConvenience ?? true);
  const buildAtWorldMinY = options.buildAtWorldMinY ?? false;
  const skipEmptySuppressSteps = options.skipEmptySuppressSteps ?? true;
  const minimumStepOffset = options.minSuppressStepOffset ?? 1;
  const uniformStepSpacing = options.uniformSuppressStepSpacing ?? true;
  if (!Number.isSafeInteger(minimumStepOffset) || minimumStepOffset < 1) {
    throw new RangeError("Minimum step Y offset must be a positive integer");
  }
  const layerGap = Math.max(options.layerGap, options.environmentalPalette?.minimumLayerGap ?? 0);
  const requestedLatePairY = options.suppress2LayerLatePairY ?? Math.max(1, layerGap) + 1;
  const suppress2LayerLatePairY = options.environmentalPalette ? Math.max(layerGap + 1, requestedLatePairY) : requestedLatePairY;
  const useCrubTech = options.useCrubTech ?? false;
  const includeTransparentBlocks = options.includeTransparentBlocks ?? false;
  const collapseStaircaseModes = options.collapseStaircaseModes ?? true;
  const includeFlatNorthline = options.includeFlatNorthline ?? false;
  const selectedMode = options.selectedMode ?? null;
  const requestedModes: BuildMode[] = getRequestedStaircaseModes(
    selectedMode,
    allSameShade,
    hasWater,
    hasTransparency,
    collapseStaircaseModes,
    includeFlatNorthline,
  );
  const suppressVisibleModes: BuildMode[] = requiresTwoLayerLateShading
    ? [...BASE_SUPPRESS_BUILD_MODES, BuildMode.Suppress2LayerLateFillers, BuildMode.Suppress2LayerLatePairs]
    : [...BASE_SUPPRESS_BUILD_MODES, BuildMode.Suppress2Layer];
  if (selectedMode && suppressVisibleModes.includes(selectedMode)) requestedModes.push(selectedMode);
  const retainedModes = options.compareModes?.length ? new Set(requestedModes) : null;
  if (retainedModes && !retainedModes.has(BuildMode.InclineUp) && !retainedModes.has(BuildMode.InclineDown)) {
    for (const mode of options.compareModes!) if (!retainedModes.has(mode)) requestedModes.push(mode);
  }
  const seenShapeSignatures = new Set<GeneratedShapeSignatureId>();
  const shapes: Partial<Record<BuildMode, GeneratedShape>> = {};

  for (const buildMode of requestedModes) {
    const internalBuildMode = getCanonicalBuildMode(buildMode);
    const generated = getGeneratedShape(colorGrid, {
      environmentalPalette: options.environmentalPalette,
      buildMode: internalBuildMode, layerGap, mixSteps, mixedStepMaxHeight, stepDirection,
      centerOut: options.suppressCenterOut === true && isSuppressStepsBuildMode(buildMode),
      paletteSeed, partyMinHeight: options.partyMinHeight, waterDrops, topAlignedWater, enableWaterConvenience,
      buildAtWorldMinY: buildAtWorldMinY && buildModeUsesWorldMinYGeometry(buildMode),
      skipEmptySuppressSteps, useCrubTech, includeTransparentBlocks, transparentPlacementMode: buildMode,
      suppress2LayerLatePairY, mixedStepPalette, groundedStepColors,
      stepSpacing: isSuppressStepsBuildMode(buildMode) && (minimumStepOffset !== 1 || !uniformStepSpacing || !!options.environmentalPalette)
        ? { minimum: minimumStepOffset, uniform: uniformStepSpacing, keepExtras: options.keepSuppressExtras === true }
        : undefined,
    });
    // Single-mode jobs still generate the full shape, but have nothing to deduplicate.
    if (options.signatures && (!options.compareModes || options.compareModes.includes(buildMode))) {
      options.signatures[buildMode] = generated.signatureId ??= getGeneratedShapeSignatureId(generated.shape);
    }
    if (!options.compareModes && requestedModes.length > 1) {
      const signatureId = generated.signatureId ??= getGeneratedShapeSignatureId(generated.shape);
      if (seenShapeSignatures.has(signatureId) && buildMode !== selectedMode) continue;
      seenShapeSignatures.add(signatureId);
    }
    if (!retainedModes || retainedModes.has(buildMode)) shapes[buildMode] = generated.shape;
  }

  return shapes;
}
