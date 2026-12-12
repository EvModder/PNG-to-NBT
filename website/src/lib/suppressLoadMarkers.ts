/**
 * Public API:
 * - buildSuppressLoadSpotMarkers()
 *
 * Callers:
 * - src/lib/nbtExport.ts
 */
import {
  DEFAULT_CRUBTECH_LAYER_GAP,
  DEFAULT_CRUBTECH_LATE_PAIRS_GAP,
  DEFAULT_SUPPRESS_LOAD_SPOT_MARKER_BLOCK,
} from "@/data/defaultSettings";
import { WATER_BASE_INDEX } from "@/data/mapColors";
import { resolveExportBlockName } from "@/lib/blockId";
import { PixelParity, getPixelParity } from "@/lib/colorGridAnalysis";
import { collectFillerRolePixels } from "@/lib/shapeAnalysis";
import { isShapeColorCell, parseShapeCoordKey } from "@/lib/shapeModel";
import { BuildMode, FillerRole, SuppressStepDirection } from "@/types/conversion";
import { ShapePartType, type GeneratedShape, type ShapePart } from "@/types/shape";
import { MAP_SIZE } from "@/utils/color";
import { buildModeSupportsCenterOut, buildModeUsesLayerGap, isCrubTechBuildMode, isSuppressBuildMode } from "@/utils/conversion";
import { buildSuppressStepPhases, buildTwoLayerLoadPhases } from "@/lib/suppressSteps";

const SUPPRESS_STEP_PAIR_LOAD_SPOT_DISTANCE = 126;
const SUPPRESS_STEP_CHECKER_LOAD_SPOT_DISTANCE = 124;
const VS_FILLER_LOAD_SPOT_ROLES = [FillerRole.ShadeVoidDominant, FillerRole.ShadeVoidRecessive] as const;
const CRUBTECH_PAUSE_LAMP_BLOCK = "minecraft:redstone_lamp[lit=true]";
const CRUBTECH_CONTINUE_LAMP_BLOCK = "minecraft:redstone_lamp[lit=false]";

type NonWaterColorCoord = { x: number; z: number };

type BuildLoadSpotMarkerOptions = {
  markSuppressLoadSpotsInSchematic?: boolean;
  suppressLoadSpotMarkerBlock?: string;
  crubTech?: boolean;
  suppressCenterOut?: boolean;
  keepSuppressExtras?: boolean;
  suppress2LayerLatePairY?: number;
};

type SparseLoadSpotTarget = {
  x: number;
  z: number;
};

type LoadSpotMarkerEntry = {
  x: number;
  y: number;
  z: number;
  blockName: string;
};

function isXAxisDirection(direction: SuppressStepDirection): boolean {
  return (
    direction === SuppressStepDirection.EastToWest ||
    direction === SuppressStepDirection.WestToEast
  );
}

function getLoadSpotCoordinate(
  direction: SuppressStepDirection,
  line: number,
  distance: number,
): number {
  switch (direction) {
    case SuppressStepDirection.EastToWest:
    case SuppressStepDirection.SouthToNorth:
      return line - distance;
    case SuppressStepDirection.NorthToSouth:
    case SuppressStepDirection.WestToEast:
      return line + distance;
  }
}

// At 127 blocks only dominant pixels reload, up to 15 to either side of the player's line.
const VS_FILLER_LOAD_SPOT_DISTANCE = 127;
const VS_FILLER_LOAD_SPOT_REACH = 15;

const DOMINANT_SPARSE_LOAD_SPOT_OFFSETS_ODD = [15, 41, 65, 89, 113] as const;
const DOMINANT_SPARSE_LOAD_SPOT_OFFSETS_EVEN = [14, 40, 64, 88, 112] as const;

function getDominantSparseLoadSpotOffsets(markerLine: number): readonly number[] {
  return (markerLine & 1) === 0
    ? DOMINANT_SPARSE_LOAD_SPOT_OFFSETS_ODD
    : DOMINANT_SPARSE_LOAD_SPOT_OFFSETS_EVEN;
}

function getNearestSparseLoadSpotOffsetIndex(
  orthogonalCoord: number,
  offsets: readonly number[],
): number {
  let bestIndex = 0;
  let bestDistance = Infinity;
  for (let i = 0; i < offsets.length; ++i) {
    const distance = Math.abs(orthogonalCoord - offsets[i]);
    if (distance < bestDistance) {
      bestDistance = distance;
      bestIndex = i;
    }
  }
  return bestIndex;
}

function buildSparseDominantLoadSpotMarkers(
  coords: readonly SparseLoadSpotTarget[],
  markerLine: number,
  stepDirection: SuppressStepDirection,
  markerY: number,
  blockName: string,
  fullStrip = false,
): LoadSpotMarkerEntry[] {
  const offsets = getDominantSparseLoadSpotOffsets(markerLine);
  const usedOffsetIndices = new Set<number>(fullStrip ? offsets.map((_, index) => index) : []);

  for (const coord of coords) {
    if (getPixelParity(coord.x, coord.z) !== PixelParity.Dominant) continue;
    usedOffsetIndices.add(
      getNearestSparseLoadSpotOffsetIndex(
        isXAxisDirection(stepDirection) ? coord.z : coord.x,
        offsets,
      ),
    );
  }

  return [...usedOffsetIndices]
    .sort((a, b) => a - b)
    .map(offsetIndex => {
      const orthogonalCoord = offsets[offsetIndex];
      return isXAxisDirection(stepDirection)
        ? { x: markerLine, y: markerY, z: orthogonalCoord, blockName }
        : { x: orthogonalCoord, y: markerY, z: markerLine, blockName };
    });
}

function getJigsawOrientation(direction: SuppressStepDirection): "up_north" | "up_south" | "up_east" | "up_west" {
  switch (direction) {
    case SuppressStepDirection.NorthToSouth:
      return "up_north";
    case SuppressStepDirection.SouthToNorth:
      return "up_south";
    case SuppressStepDirection.EastToWest:
      return "up_east";
    case SuppressStepDirection.WestToEast:
      return "up_west";
  }
}

function orientLoadSpotMarkerBlockName(blockName: string, direction: SuppressStepDirection): string {
  const bracketIdx = blockName.indexOf("[");
  const baseName = bracketIdx < 0 ? blockName : blockName.slice(0, bracketIdx);
  if (baseName !== "minecraft:jigsaw" && baseName !== "jigsaw") return blockName;

  const orientationProp = `orientation=${getJigsawOrientation(direction)}`;
  if (bracketIdx < 0) return `${baseName}[${orientationProp}]`;

  const props = blockName
    .slice(bracketIdx + 1, -1)
    .split(",")
    .map(part => part.trim())
    .filter(Boolean)
    .filter(part => !part.startsWith("orientation="));
  props.push(orientationProp);
  return `${baseName}[${props.join(",")}]`;
}

function getMarkerY(part: ShapePart): number | null {
  let minSupportFloorY = Infinity;
  for (const y of part.supportFloorYs) {
    if (y < minSupportFloorY) minSupportFloorY = y;
  }
  // Mixed north/south steps can raise every color block above the phase's base.
  return Number.isFinite(minSupportFloorY) ? minSupportFloorY + 1 : null;
}

function getShapeMarkerY(shape: GeneratedShape): number | null {
  let minSupportFloorY = Infinity;
  for (const part of shape.parts) {
    for (const y of part.supportFloorYs) {
      if (y < minSupportFloorY) minSupportFloorY = y;
    }
  }
  if (Number.isFinite(minSupportFloorY)) return minSupportFloorY + 1;
  // A build at the world's lowest Y has no floor; its own lowest layer stands in.
  const minY = Math.min(...shape.parts.map(part => part.bounds.minY));
  return Number.isFinite(minY) ? minY : null;
}

function getMaxSupportFloorY(shape: GeneratedShape): number | null {
  let maxSupportFloorY = -Infinity;
  for (const part of shape.parts) {
    for (const y of part.supportFloorYs) {
      if (y > maxSupportFloorY) maxSupportFloorY = y;
    }
  }
  return Number.isFinite(maxSupportFloorY) ? maxSupportFloorY : null;
}

function getDefaultCrubTechLatePairY(shape: GeneratedShape): number {
  const maxSupportFloorY = getMaxSupportFloorY(shape);
  if (maxSupportFloorY === null) return DEFAULT_CRUBTECH_LAYER_GAP + DEFAULT_CRUBTECH_LATE_PAIRS_GAP;
  return maxSupportFloorY + 1;
}

function getCrubTechSignalLampY(shape: GeneratedShape, latePairY: number): number | null {
  const maxSupportFloorY = getMaxSupportFloorY(shape);
  if (maxSupportFloorY === null) return null;
  return Math.max(maxSupportFloorY, latePairY - 1) + 4;
}

function getNonWaterColorCoords(part: ShapePart): NonWaterColorCoord[] {
  const coords: NonWaterColorCoord[] = [];
  for (const [coord, cell] of part.cells) {
    if (!isShapeColorCell(cell)) continue;
    if (!cell.isCustom && cell.id === WATER_BASE_INDEX) continue;
    const [x, , z] = parseShapeCoordKey(coord);
    if (x < 0 || x >= MAP_SIZE || z < 0 || z >= MAP_SIZE) {
      throw new Error(`Invalid load spot source coord (${x}, ${z}); expected within [0, ${MAP_SIZE - 1}]`);
    }
    coords.push({ x, z });
  }
  return coords;
}

function buildSuppressStepPairMarkers(
  loadLine: number,
  stepDirection: SuppressStepDirection,
  markerY: number,
  markerBlockName: string,
): LoadSpotMarkerEntry[] {
  const markerLine = getLoadSpotCoordinate(
    stepDirection,
    loadLine,
    SUPPRESS_STEP_PAIR_LOAD_SPOT_DISTANCE,
  );
  const markers: LoadSpotMarkerEntry[] = [];

  if (isXAxisDirection(stepDirection)) {
    for (let z = 0; z < MAP_SIZE; ++z) {
      const marker = {
        x: markerLine,
        y: markerY,
        z,
        blockName: orientLoadSpotMarkerBlockName(markerBlockName, stepDirection),
      };
      if (getPixelParity(marker.x, marker.z) !== PixelParity.Recessive) continue;
      markers.push(marker);
    }
    return markers;
  }

  for (let x = 0; x < MAP_SIZE; ++x) {
    const marker = {
      x,
      y: markerY,
      z: markerLine,
      blockName: orientLoadSpotMarkerBlockName(markerBlockName, stepDirection),
    };
    if (getPixelParity(marker.x, marker.z) !== PixelParity.Recessive) continue;
    markers.push(marker);
  }
  return markers;
}

function buildSuppressStepCheckerMarkers(
  coords: readonly NonWaterColorCoord[],
  loadLine: number,
  stepDirection: SuppressStepDirection,
  markerY: number,
  markerBlockName: string,
  fullStrip = false,
): LoadSpotMarkerEntry[] {
  const markerLine = getLoadSpotCoordinate(
    stepDirection,
    loadLine,
    SUPPRESS_STEP_CHECKER_LOAD_SPOT_DISTANCE,
  );
  return buildSparseDominantLoadSpotMarkers(
    coords,
    markerLine,
    stepDirection,
    markerY,
    orientLoadSpotMarkerBlockName(markerBlockName, stepDirection),
    fullStrip,
  );
}

function buildTwoLayerLoadSpotMarkers(
  shape: GeneratedShape,
  direction: SuppressStepDirection,
  markerBlockName: string,
  centerOut: boolean,
): LoadSpotMarkerEntry[] {
  const markerY = getShapeMarkerY(shape);
  if (markerY === null) return [];
  return buildTwoLayerLoadPhases(direction, centerOut).flatMap(phase => phase.fronts.flatMap(front => {
    // Initial one-way load lines can cross the build or north border; leave them unmarked.
    if (front.loadLine >= (phase.axis === "x" ? 0 : -1) && front.loadLine < MAP_SIZE) return [];
    return buildSparseDominantLoadSpotMarkers(
      [], front.loadLine, front.direction, markerY, orientLoadSpotMarkerBlockName(markerBlockName, front.direction), true,
    );
  }));
}

function buildSuppressStepLoadSpotMarkers(
  shape: GeneratedShape,
  buildMode: BuildMode,
  stepDirection: SuppressStepDirection,
  enabled: boolean,
  markerBlockName: string,
  centerOut: boolean,
  keepExtras: boolean,
): LoadSpotMarkerEntry[] {
  if (!enabled || shape.partType !== ShapePartType.SuppressStepPhases) return [];
  if (buildMode !== BuildMode.SuppressStepPairs && buildMode !== BuildMode.SuppressStepChecker) return [];

  const specs = buildSuppressStepPhases(buildMode, stepDirection, centerOut);
  const fullStrip = centerOut || keepExtras;
  const markers: LoadSpotMarkerEntry[] = [];
  for (const part of shape.parts) {
    // Mixed steps contain borrowed colors; skipped steps retain their original phase index.
    if (part.suppressStepIndex === undefined) continue;
    const spec = specs[part.suppressStepIndex];
    if (!spec) throw new Error(`Missing suppress step spec for phase ${part.suppressStepIndex}`);
    // Full routes also cover transparent cleanup targets, even in otherwise empty phases.
    const coords = fullStrip ? [] : getNonWaterColorCoords(part);
    if (!fullStrip && coords.length === 0) continue;
    const markerY = getMarkerY(part);
    if (markerY === null) continue;
    for (const front of spec.fronts) {
      const frontCoords = coords.filter(coord => front.includeAt(coord.x, coord.z));
      markers.push(
        ...(buildMode === BuildMode.SuppressStepPairs
          ? buildSuppressStepPairMarkers(front.loadLine, front.direction, markerY, markerBlockName)
          : !fullStrip && frontCoords.length === 0
            ? []
            : buildSuppressStepCheckerMarkers(frontCoords, front.loadLine, front.direction, markerY, markerBlockName, fullStrip)),
      );
    }
  }
  return markers;
}

// The fewest spots on one line that reach every target of its row, or column, of pixels.
// Each prefers a target's own column, so the spot and the pixels it reloads line up.
function pickVsFillerLoadSpots(targets: readonly number[], isBlocked: (coord: number) => boolean): number[] {
  const sorted = [...new Set(targets)].sort((a, b) => a - b);
  const spots: number[] = [];
  for (let i = 0; i < sorted.length;) {
    const first = sorted[i];
    // The farthest usable spot from the first target left covers the most targets after it.
    let farthest = Math.min(MAP_SIZE - 1, first + VS_FILLER_LOAD_SPOT_REACH);
    while (isBlocked(farthest) && farthest > Math.max(0, first - VS_FILLER_LOAD_SPOT_REACH)) --farthest;
    let end = i;
    while (end < sorted.length && sorted[end] <= farthest + VS_FILLER_LOAD_SPOT_REACH) ++end;
    const last = sorted[end - 1], middle = (first + last) / 2;
    const served = new Set(sorted.slice(i, end));
    let best = farthest;
    const rank = (coord: number) => (served.has(coord) ? 0 : MAP_SIZE) + Math.abs(coord - middle);
    for (let coord = Math.max(0, last - VS_FILLER_LOAD_SPOT_REACH); coord < farthest; ++coord) {
      if (!isBlocked(coord) && rank(coord) < rank(best)) best = coord;
    }
    spots.push(best);
    i = end;
  }
  return spots;
}

// The Y above the top block of each column, the row north of the build included.
function getColumnTopYs(shape: GeneratedShape): Map<number, number> {
  const tops = new Map<number, number>();
  for (const part of shape.parts) {
    for (const [coord] of part.cells) {
      const [x, y, z] = parseShapeCoordKey(coord);
      if (x < 0 || x >= MAP_SIZE || z < -1 || z >= MAP_SIZE) continue;
      const column = x * (MAP_SIZE + 1) + z + 1;
      if ((tops.get(column) ?? -Infinity) <= y) tops.set(column, y + 1);
    }
  }
  return tops;
}

function buildVsFillerLoadSpotMarkers(
  shape: GeneratedShape,
  stepDirection: SuppressStepDirection,
  enabled: boolean,
  markerBlockName: string,
): LoadSpotMarkerEntry[] {
  if (!enabled) return [];
  const markerY = getShapeMarkerY(shape);
  if (markerY === null) return [];

  const xAxis = isXAxisDirection(stepDirection);
  const blockName = orientLoadSpotMarkerBlockName(markerBlockName, stepDirection);
  // One line of spots per row, or column, of pixels to reload: 127 blocks from it.
  const lines = new Map<number, { targets: number[]; unsafe: Set<number> }>();

  for (const { x, z, role } of collectFillerRolePixels(shape, VS_FILLER_LOAD_SPOT_ROLES)) {
    // VS-1 reloads its own transparent pixel; VS-2 reloads the color pixel south of it.
    const reloadsFiller = role === FillerRole.ShadeVoidDominant;
    const targetZ = reloadsFiller ? z : z + 1;
    if (targetZ >= MAP_SIZE) {
      throw new Error(`Invalid VS load spot target z ${targetZ}; expected within [0, ${MAP_SIZE - 1}]`);
    }
    const markerLine = getLoadSpotCoordinate(stepDirection, xAxis ? x : targetZ, VS_FILLER_LOAD_SPOT_DISTANCE);
    let line = lines.get(markerLine);
    if (!line) lines.set(markerLine, line = { targets: [], unsafe: new Set() });
    line.targets.push(xAxis ? targetZ : x);
    // The pair's other pixel must keep its shade.
    // Where it lies between the player and the target, a spot in its own column would reload it too.
    if (stepDirection === (reloadsFiller ? SuppressStepDirection.NorthToSouth : SuppressStepDirection.SouthToNorth)) line.unsafe.add(x);
  }

  let columnTopYs: Map<number, number> | undefined;
  const markers: LoadSpotMarkerEntry[] = [];
  for (const [markerLine, { targets, unsafe }] of lines) {
    // Markers are an overlay, never built.
    // Where the line crosses the build, each sits on top of its column rather than inside it.
    const crossesBuild = markerLine >= (xAxis ? 0 : -1) && markerLine < MAP_SIZE;
    for (const coord of pickVsFillerLoadSpots(targets, coord => unsafe.has(coord))) {
      const [x, z] = xAxis ? [markerLine, coord] : [coord, markerLine];
      const y = crossesBuild ? (columnTopYs ??= getColumnTopYs(shape)).get(x * (MAP_SIZE + 1) + z + 1) ?? markerY : markerY;
      markers.push({ x, y, z, blockName });
    }
  }

  return markers;
}

function getCrubTechStepStartX(x: number): number {
  return Math.min(MAP_SIZE - 1, x | 1);
}

function buildCrubTechSignalLamps(
  shape: GeneratedShape,
  buildMode: BuildMode,
  enabled: boolean,
  latePairY: number,
): LoadSpotMarkerEntry[] {
  // Plain 2-layer has no late build pass, so it emits no pause/continue lamps.
  if (!enabled || buildMode !== BuildMode.Suppress2LayerLatePairs) {
    return [];
  }
  const lampY = getCrubTechSignalLampY(shape, latePairY);
  if (lampY === null) return [];

  const stepStartXs = new Set<number>();
  for (const part of shape.parts) {
    for (const [coord] of part.cells) {
      const [x, y, z] = parseShapeCoordKey(coord);
      if (y !== latePairY || x < 0 || x >= MAP_SIZE || z < 0 || z >= MAP_SIZE) continue;
      stepStartXs.add(getCrubTechStepStartX(x));
    }
  }

  return Array.from(
    { length: MAP_SIZE / 2 },
    (_, index) => MAP_SIZE - 1 - index * 2,
  )
    .map(x => ({
      x,
      y: lampY,
      z: MAP_SIZE,
      blockName: stepStartXs.has(x) ? CRUBTECH_PAUSE_LAMP_BLOCK : CRUBTECH_CONTINUE_LAMP_BLOCK,
    }));
}

// Callers:
// - src/lib/nbtExport.ts
export function buildSuppressLoadSpotMarkers(
  shape: GeneratedShape,
  buildMode: BuildMode,
  stepDirection: SuppressStepDirection,
  options: BuildLoadSpotMarkerOptions,
): LoadSpotMarkerEntry[] {
  const markerBlockName = resolveExportBlockName(options.suppressLoadSpotMarkerBlock ?? DEFAULT_SUPPRESS_LOAD_SPOT_MARKER_BLOCK);
  const crubTechLatePairY = options.suppress2LayerLatePairY ?? getDefaultCrubTechLatePairY(shape);
  const centerOut = options.suppressCenterOut === true && buildModeSupportsCenterOut(buildMode, options.crubTech);
  return [
    ...buildSuppressStepLoadSpotMarkers(shape, buildMode, stepDirection, options.markSuppressLoadSpotsInSchematic === true, markerBlockName, centerOut, options.keepSuppressExtras === true),
    ...(buildModeUsesLayerGap(buildMode) && options.markSuppressLoadSpotsInSchematic && !(options.crubTech && isCrubTechBuildMode(buildMode))
      ? buildTwoLayerLoadSpotMarkers(shape, stepDirection, markerBlockName, centerOut) : []),
    ...buildCrubTechSignalLamps(
      shape,
      buildMode,
      options.crubTech === true,
      crubTechLatePairY,
    ),
    ...buildVsFillerLoadSpotMarkers(
      shape,
      stepDirection,
      options.markSuppressLoadSpotsInSchematic === true && !isSuppressBuildMode(buildMode),
      markerBlockName,
    ),
  ];
}
