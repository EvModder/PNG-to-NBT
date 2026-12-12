/**
 * Public API:
 * - convertToNbt()
 * - convertToNbtEntries()
 * - getExportHeight()
 * - getCrubTechLayerSplitSectionCount()
 * - convertToCrubTechLayerSplitNbtEntries()
 *
 * Callers:
 * - src/Index.tsx
 * - src/api/generateTile.ts
 */
import { MAP_SIZE } from "@/utils/color";
import {
  DEFAULT_NBT_AUTHOR,
  DEFAULT_MINECRAFT_VERSION,
  DEFAULT_CRUBTECH_LIGHT_WATER_DROP,
  DEFAULT_CRUBTECH_FLAT_WATER_DROP,
  DEFAULT_CRUBTECH_DARK_WATER_DROP,
} from "@/data/defaultSettings";
import type { GeneratedShape, ShapeColorRef, ShapePart } from "@/types/shape";
import { CRUBTECH_NOOBLINE_FILLER_BLOCK, buildFillerAssignmentMap } from "./fillerRules";
import { type ColorBlockSelections } from "./blockId";
import { gzipCompress, writeStructureNbt } from "@/utils/nbtWriter";
import { MINECRAFT_VERSIONS, type MinecraftVersion } from "@/data/minecraftVersions";
import { getVersionedBlockName, isBlockAvailable } from "./minecraftVersion";
import { createZip } from "@/utils/zip";
import { BuildMode, FillerRole, SuppressStepDirection, type FillerAssignment } from "@/types/conversion";
import { Shade, WATER_BASE_INDEX } from "@/data/mapColors";
import { buildModeUsesLayerGap, isCrubTechBuildMode, isSuppressBuildMode } from "@/utils/conversion";
import {
  isShapeColorCell,
  isShapeFillerCell,
  isWithinShapeBounds,
  NO_SUPPORT_FLOORS,
  parseShapeCoordKey,
  toShapeCoordKey,
  createShapeResolver,
} from "./shapeModel";
import { buildSuppressLoadSpotMarkers } from "./suppressLoadMarkers";
import { appendSuppressClearanceMarkers } from "./suppressClearance";
import { getScaffoldingDistances } from "./shapeAnalysis";

interface ExportOptions extends ColorBlockSelections {
  blockUnavailableMessage?: (block: string, version: MinecraftVersion) => string;
  fillerAssignments: FillerAssignment[];
  applySupportFloorYs: boolean;
  collapseDuplicatePaletteStates?: boolean;
  forceXZ128?: boolean;
  footprint?: { width: number; depth: number };
  forceZ129?: boolean;
  xColumnRange?: [number, number];
  phaseRange?: [number, number];
  westEastSlope?: WestEastSlopeOptions;
  baseName: string;
  buildMode: BuildMode;
  suppressStepDirection: SuppressStepDirection;
  suppressCenterOut?: boolean;
  keepSuppressExtras?: boolean;
  suppress2LayerLatePairY?: number;
  crubTech?: boolean;
  markSuppressLoadSpotsInSchematic?: boolean;
  suppressLoadSpotMarkerBlock?: string;
}

type WestEastSlopeOptions = {
  run: number;
  rise: number;
};

type ExportPaletteRole = "visible" | "convenience" | "shading" | "vs_filler" | "support";
const EXPORT_PALETTE_ROLE_ORDER = ["visible", "shading", "vs_filler", "support", "convenience"] as const;
const CRUBTECH_PLATFORM_BLOCK_NAME = "minecraft:glass";
const CRUBTECH_GLASS_PANE_BLOCK_NAME = "minecraft:glass_pane[east=true,north=true,south=true,west=true]";
const CRUBTECH_WATERLOGGED_GLASS_PANE_BLOCK_NAME = "minecraft:glass_pane[east=true,north=true,south=true,west=true,waterlogged=true]";
const CRUBTECH_CATCHER_CHAIN_BLOCK_NAME = "minecraft:iron_chain[axis=z]";
const CRUBTECH_FALLING_WATER_BLOCK_NAME = "minecraft:water[level=8]";

interface PaletteIndexedBlock {
  x: number;
  y: number;
  z: number;
  state: number;
}

interface PaletteSourceBlock {
  x: number;
  y: number;
  z: number;
  blockName: string;
  paletteRole?: ExportPaletteRole;
}

function comparePaletteSourceBlocks(left: PaletteSourceBlock, right: PaletteSourceBlock): number {
  if (left.x !== right.x) return left.x - right.x;
  if (left.z !== right.z) return left.z - right.z;
  return right.y - left.y;
}

function getExportPaletteRoleForFiller(role: FillerRole): ExportPaletteRole {
  switch (role) {
    case FillerRole.StairStep:
    case FillerRole.WaterPath:
      return "convenience";
    case FillerRole.ShadeNorthRow:
    case FillerRole.ShadeNorthRowBreakable:
    case FillerRole.ShadeNorthRowPushable:
    case FillerRole.ShadeSuppress:
    case FillerRole.ShadeSuppressBreakable:
    case FillerRole.ShadeSuppressPushable:
    case FillerRole.ShadeSuppressLate:
      return "shading";
    case FillerRole.ShadeVoidDominant:
    case FillerRole.ShadeVoidRecessive:
      return "vs_filler";
    case FillerRole.SupportAll:
    case FillerRole.GrowthCover:
    case FillerRole.CoralSupport:
    case FillerRole.SupportFragile:
    case FillerRole.SupportRetained:
    case FillerRole.SupportBreakable:
    case FillerRole.SupportPushable:
    case FillerRole.SupportWaterBase:
    case FillerRole.SupportWaterSides:
    case FillerRole.SupportWaterSidesCovered:
      return "support";
  }
  const exhaustiveCheck: never = role;
  return exhaustiveCheck;
}

const TRIPWIRE = "minecraft:tripwire";
const WIRE_NEIGHBORS = [
  ["north", 0, -1, "south"], ["east", 1, 0, "west"], ["south", 0, 1, "north"], ["west", -1, 0, "east"],
] as const;

// Resolve after clipping, splitting and slopes: only neighbors in this NBT can be predicted.
function connectTripwires(byCoord: ReadonlyMap<string, PaletteSourceBlock>): void {
  for (const wire of byCoord.values()) {
    const name = wire.blockName;
    if (name !== TRIPWIRE && !name.startsWith("minecraft:tripwire[")) continue;
    const props = name === TRIPWIRE ? [] : name.slice(TRIPWIRE.length + 1, -1).split(",")
      .filter(prop => !/^\s*(north|east|south|west)\s*=/.test(prop));
    for (const [direction, dx, dz, opposite] of WIRE_NEIGHBORS) {
      const neighbor = byCoord.get(`${wire.x + dx},${wire.y},${wire.z + dz}`)?.blockName;
      if (!neighbor) continue;
      if (neighbor === TRIPWIRE || neighbor.startsWith("minecraft:tripwire[")
        || (neighbor === "minecraft:tripwire_hook" || neighbor.startsWith("minecraft:tripwire_hook["))
          && (neighbor.match(/(?:\[|,)\s*facing\s*=\s*(\w+)/)?.[1] ?? "north") === opposite) props.push(`${direction}=true`);
    }
    wire.blockName = props.length ? `${TRIPWIRE}[${props.join(",")}]` : TRIPWIRE;
  }
}

function buildStructurePaletteStateEntries(
  blocks: readonly PaletteSourceBlock[],
  collapseDuplicatePaletteStates: boolean,
  dataVersion: number,
): { paletteBlockIds: string[]; stateBlocks: PaletteIndexedBlock[] } {
  const paletteBlockIds: string[] = [];
  const blockIndexesByRole: Record<ExportPaletteRole, number[]> = {
    visible: [],
    convenience: [],
    shading: [],
    vs_filler: [],
    support: [],
  };
  const stateByBlockIndex = new Array<number>(blocks.length);
  const sharedPaletteIndexByBlockName = collapseDuplicatePaletteStates ? new Map<string, number>() : null;

  let tripwires: Map<string, PaletteSourceBlock> | undefined;
  for (let index = 0; index < blocks.length; index += 1) {
    const block = blocks[index];
    blockIndexesByRole[block.paletteRole ?? "visible"].push(index);
    if (block.blockName.startsWith(TRIPWIRE)) (tripwires ??= new Map()).set(`${block.x},${block.y},${block.z}`, block);
  }
  if (tripwires) connectTripwires(tripwires);

  for (const paletteRole of EXPORT_PALETTE_ROLE_ORDER) {
    const paletteIndexByBlockName = sharedPaletteIndexByBlockName ?? new Map<string, number>();
    for (const blockIndex of blockIndexesByRole[paletteRole]) {
      const sourceName = blocks[blockIndex].blockName;
      let state = paletteIndexByBlockName.get(sourceName);
      if (state === undefined) {
        const blockName = getVersionedBlockName(sourceName, dataVersion);
        state = paletteIndexByBlockName.get(blockName);
        if (state === undefined) {
          state = paletteBlockIds.length;
          paletteIndexByBlockName.set(blockName, state);
          paletteBlockIds.push(blockName);
        }
        paletteIndexByBlockName.set(sourceName, state);
      }
      stateByBlockIndex[blockIndex] = state;
    }
  }

  return {
    paletteBlockIds,
    stateBlocks: blocks.map((block, index) => ({
      x: block.x,
      y: block.y,
      z: block.z,
      state: stateByBlockIndex[index]!,
    })),
  };
}

interface NbtExportEntry {
  name: string;
  data: Uint8Array;
}

type ExportBoundsOptions = Pick<
  ExportOptions,
  "buildMode" | "suppressStepDirection" | "markSuppressLoadSpotsInSchematic" | "crubTech" | "forceXZ128" | "forceZ129" | "footprint"
>;

function hasCrubTechPauseMarkers(options: ExportBoundsOptions): boolean {
  return options.crubTech === true && options.buildMode === BuildMode.Suppress2LayerLatePairs;
}

function getLoadMarkerDistance(options: ExportBoundsOptions): number {
  if (!options.markSuppressLoadSpotsInSchematic) return 0;
  if (options.buildMode === BuildMode.SuppressStepPairs) return 127;
  if (options.buildMode === BuildMode.SuppressStepChecker) return 126;
  if (buildModeUsesLayerGap(options.buildMode) && !(options.crubTech && isCrubTechBuildMode(options.buildMode))) return 127;
  if (!isSuppressBuildMode(options.buildMode)) return 127;
  return 0;
}

function validateExportHorizontalBounds(
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  options: ExportBoundsOptions,
): void {
  const loadMarkerDistance = getLoadMarkerDistance(options);
  const direction = options.suppressStepDirection;
  const extendsX =
    loadMarkerDistance > 0 &&
    (direction === SuppressStepDirection.EastToWest || direction === SuppressStepDirection.WestToEast);
  const extendsZ =
    loadMarkerDistance > 0 &&
    (direction === SuppressStepDirection.NorthToSouth || direction === SuppressStepDirection.SouthToNorth);
  const minExpectedX = extendsX ? -loadMarkerDistance : 0;
  const maxExpectedX = (options.footprint?.width ?? MAP_SIZE) - 1 + (extendsX ? loadMarkerDistance : 0);
  const minExpectedZ = extendsZ ? -loadMarkerDistance : -1;
  const maxExpectedZ = Math.max(
    (options.footprint?.depth ?? MAP_SIZE) - 1 + (extendsZ ? loadMarkerDistance : 0),
    hasCrubTechPauseMarkers(options) ? MAP_SIZE : MAP_SIZE - 1,
  );

  if (minX < minExpectedX || maxX > maxExpectedX) {
    throw new Error(`Invalid shape x range during export: [${minX}, ${maxX}] (expected within [${minExpectedX}, ${maxExpectedX}])`);
  }
  if (minZ < minExpectedZ || maxZ > maxExpectedZ) {
    throw new Error(`Invalid shape z range during export: [${minZ}, ${maxZ}] (expected within [${minExpectedZ}, ${maxExpectedZ}])`);
  }
}

function getWaterColumnTopY(part: ShapePart): Map<number, number> {
  const topYByColumn = new Map<number, number>();

  for (const [coord, cell] of part.cells) {
    if (!isShapeColorCell(cell) || cell.isCustom || cell.id !== WATER_BASE_INDEX) continue;
    const [x, y, z] = parseShapeCoordKey(coord);
    const columnKey = toShapeCoordKey(x, 0, z);
    const currentTopY = topYByColumn.get(columnKey);
    if (currentTopY === undefined || y > currentTopY) topYByColumn.set(columnKey, y);
  }

  return topYByColumn;
}

function resolveExportShapeColorBlockName(
  color: ShapeColorRef,
  x: number,
  y: number,
  z: number,
  waterTopYByColumn: ReadonlyMap<number, number>,
  resolver: ReturnType<typeof createShapeResolver>,
): string | null {
  const blockName = resolver.color(color);
  if (!blockName) return null;
  if (color.isCustom || color.id !== WATER_BASE_INDEX) return blockName;

  const waterTopY = waterTopYByColumn.get(toShapeCoordKey(x, 0, z));
  if (waterTopY === undefined || y >= waterTopY) return blockName;

  const blockBaseName = blockName.split("[", 1)[0];
  return blockBaseName === "minecraft:water" ? "minecraft:water[level=8]" : blockName;
}

function materializePart(part: ShapePart, options: ExportOptions, supportFloorYs: ReadonlySet<number>): PaletteSourceBlock[] {
  const resolved: PaletteSourceBlock[] = [];
  const fillerAssignments = buildFillerAssignmentMap(options.fillerAssignments);
  const waterTopYByColumn = getWaterColumnTopY(part);
  const colors = createShapeResolver(options, fillerAssignments);

  for (const [coord, cell] of part.cells) {
    if (!isShapeColorCell(cell)) continue;
    const [x, y, z] = parseShapeCoordKey(coord);
    const blockName = resolveExportShapeColorBlockName(cell, x, y, z, waterTopYByColumn, colors);
    if (!blockName) continue;
    resolved.push({ x, y, z, blockName });
  }

  if (options.fillerAssignments.length === 0) return resolved;

  if (options.crubTech) {
    for (const role of [FillerRole.ShadeNorthRowBreakable, FillerRole.ShadeNorthRowPushable]) {
      if (fillerAssignments.has(role)) fillerAssignments.set(role, CRUBTECH_NOOBLINE_FILLER_BLOCK);
    }
  }
  // A resolver of its own, since it keeps what it resolved with the assignments before that change.
  const fillers = createShapeResolver(options, fillerAssignments);
  for (const [coord, cell] of part.cells) {
    if (!isShapeFillerCell(cell)) continue;
    const [x, y, z] = parseShapeCoordKey(coord);
    if (!isWithinShapeBounds({ x, y, z }, part.bounds, supportFloorYs)) continue;
    const filler = fillers.filler(part, coord, cell);
    if (!filler?.blockName) continue;
    resolved.push({ x, y, z, blockName: filler.blockName, paletteRole: getExportPaletteRoleForFiller(filler.role) });
  }

  return resolved.toSorted(comparePaletteSourceBlocks);
}

const SCAFFOLDING = "minecraft:scaffolding";

// Write the support state the game derives, since bare scaffolding loads as distance=7 and verifiers flag every grounded scaffold.
// Only non-default values are added; unsupported scaffolds keep the default, as the game breaks them anyway.
// Runs per part, before any slope or split moves blocks away from the floor coordinates.
function setScaffoldingStates(blocks: readonly PaletteSourceBlock[], supportFloorYs: ReadonlySet<number>, dataVersion: number): void {
  const scaffolds = new Map(blocks.filter(block => block.blockName.startsWith(SCAFFOLDING))
    .map(block => [toShapeCoordKey(block.x, block.y, block.z), block]));
  if (!scaffolds.size) return;
  // Only the blocks under scaffolds matter; a large joined export can hold millions.
  const under = new Map([...scaffolds.values()].map(({ x, y, z }) => [toShapeCoordKey(x, y - 1, z), ""]));
  for (const block of blocks) {
    const key = toShapeCoordKey(block.x, block.y, block.z);
    if (under.has(key)) under.set(key, block.blockName);
  }
  for (const [coord, distance] of getScaffoldingDistances(scaffolds, coord => under.get(coord), supportFloorYs, dataVersion)) {
    const scaffold = scaffolds.get(coord)!;
    const props = scaffold.blockName.slice(SCAFFOLDING.length + 1, -1).split(",")
      .filter(prop => prop && !/^\s*(distance|bottom)\s*=/.test(prop));
    props.push(`distance=${distance}`);
    if (distance > 0 && !scaffolds.has(toShapeCoordKey(scaffold.x, scaffold.y - 1, scaffold.z))) props.push("bottom=true");
    scaffold.blockName = `${SCAFFOLDING}[${props.join(",")}]`;
  }
}

function materializeShapeParts(shape: GeneratedShape, options: ExportOptions): PaletteSourceBlock[][] {
  const dataVersion = MINECRAFT_VERSIONS[options.minecraftVersion ?? DEFAULT_MINECRAFT_VERSION].dataVersion;
  const parts = shape.parts.map(part => {
    const supportFloorYs = options.applySupportFloorYs ? part.supportFloorYs : NO_SUPPORT_FLOORS;
    const blocks = materializePart(part, options, supportFloorYs);
    setScaffoldingStates(blocks, supportFloorYs, dataVersion);
    return blocks;
  });
  if (options.keepSuppressExtras) {
    appendSuppressClearanceMarkers(shape, parts);
  }
  return parts;
}

// The Y offset of each X column, or null without a slope.
function getWestEastSlope(options: ExportOptions): ((x: number) => number) | null {
  if (!options.westEastSlope || isSuppressBuildMode(options.buildMode)) return null;
  const rise = Number.isFinite(options.westEastSlope.rise) ? Math.trunc(options.westEastSlope.rise) : 0;
  if (rise === 0) return null;
  const rawRun = Number.isFinite(options.westEastSlope.run) ? Math.trunc(options.westEastSlope.run) : 1;
  const run = Math.max(1, Math.min(MAP_SIZE - 1, rawRun));
  const width = options.footprint?.width ?? MAP_SIZE;
  // Positive rise follows increasing X, which is west-to-east in the map preview/export grid.
  return x => x < 0 || x >= width ? 0 : Math.floor(x / run) * rise;
}

function applyWestEastSlope(blocks: PaletteSourceBlock[], options: ExportOptions): void {
  const slope = getWestEastSlope(options);
  if (slope) for (const block of blocks) block.y += slope(block.x);
}

function normalizeAndMeasure<T extends { x: number; y: number; z: number }>(
  blocks: T[],
  options: ExportBoundsOptions,
): { sizeX: number; sizeY: number; sizeZ: number } {
  const crubTechForcesBounds = options.crubTech === true && isCrubTechBuildMode(options.buildMode);
  const forceXZ128 = crubTechForcesBounds || options.forceXZ128 !== false;
  const forceZ129 = crubTechForcesBounds || options.forceZ129 === true;
  if (blocks.length === 0) {
    return {
      sizeX: options.footprint?.width ?? MAP_SIZE,
      sizeY: 1,
      sizeZ: (options.footprint?.depth ?? MAP_SIZE) + (forceZ129 ? 1 : 0),
    };
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const block of blocks) {
    if (block.x < minX) minX = block.x;
    if (block.x > maxX) maxX = block.x;
    if (block.y < minY) minY = block.y;
    if (block.y > maxY) maxY = block.y;
    if (block.z < minZ) minZ = block.z;
    if (block.z > maxZ) maxZ = block.z;
  }
  validateExportHorizontalBounds(minX, maxX, minZ, maxZ, options);
  const normalizedMinX = forceXZ128 ? Math.min(minX, 0) : minX;
  const normalizedMaxX = forceXZ128 ? Math.max(maxX, (options.footprint?.width ?? MAP_SIZE) - 1) : maxX;
  const normalizedMinZ = forceXZ128 || forceZ129 ? Math.min(minZ, forceZ129 ? -1 : 0) : minZ;
  const normalizedMaxZ = forceXZ128 || forceZ129 ? Math.max(maxZ, (options.footprint?.depth ?? MAP_SIZE) - 1) : maxZ;
  const xShift = -normalizedMinX;
  const zShift = -normalizedMinZ;

  for (const block of blocks) {
    block.x += xShift;
    block.y -= minY;
    block.z += zShift;
  }

  return {
    sizeX: normalizedMaxX - normalizedMinX + 1,
    sizeY: maxY - minY + 1,
    sizeZ: normalizedMaxZ - normalizedMinZ + 1,
  };
}

function appendCrubTechPlatformBlocks(
  blocks: PaletteSourceBlock[],
  shape: GeneratedShape,
  options: ExportOptions,
): void {
  if (options.crubTech !== true || !isCrubTechBuildMode(options.buildMode)) return;

  const platformYs = new Set<number>();
  for (const part of shape.parts) {
    for (const y of part.supportFloorYs) platformYs.add(y);
  }
  // Plain 2-layer has no late build pass, so it gets no late-pair platform (or lamps).
  if (options.buildMode === BuildMode.Suppress2LayerLatePairs && options.suppress2LayerLatePairY !== undefined) {
    platformYs.add(options.suppress2LayerLatePairY - 1);
  }
  if (platformYs.size === 0) return;

  const bottomPlatformY = Math.min(...platformYs);
  const shadeLayerYs = {
    [Shade.Dark]: bottomPlatformY - DEFAULT_CRUBTECH_DARK_WATER_DROP,
    [Shade.Flat]: bottomPlatformY - DEFAULT_CRUBTECH_FLAT_WATER_DROP,
    [Shade.Light]: bottomPlatformY - DEFAULT_CRUBTECH_LIGHT_WATER_DROP,
  } as const;
  const waterShadeByCoord = new Map<number, Shade>();
  for (const part of shape.parts) {
    for (const [coord, cell] of part.cells) {
      if (!isShapeColorCell(cell) || cell.isCustom || cell.id !== WATER_BASE_INDEX) continue;
      const [x, y, z] = parseShapeCoordKey(coord);
      if (x < 0 || x >= MAP_SIZE || z < 0 || z >= MAP_SIZE) continue;
      const shade = y === shadeLayerYs[Shade.Light]
        ? Shade.Light
        : y === shadeLayerYs[Shade.Flat]
          ? Shade.Flat
          : y === shadeLayerYs[Shade.Dark]
            ? Shade.Dark
            : null;
      if (shade !== null) waterShadeByCoord.set(x * MAP_SIZE + z, shade);
    }
  }
  if (waterShadeByCoord.size === 0) {
    platformYs.delete(bottomPlatformY);
    if (platformYs.size === 0) return;
  }

  const blockIndexByCoord = new Map<number, number>(blocks.map((block, index) => [toShapeCoordKey(block.x, block.y, block.z), index]));
  const upsertBlock = (x: number, y: number, z: number, blockName: string, replace = false) => {
    const key = toShapeCoordKey(x, y, z);
    const existingIndex = blockIndexByCoord.get(key);
    if (existingIndex !== undefined) {
      if (replace) {
        blocks[existingIndex].blockName = blockName;
        blocks[existingIndex].paletteRole = "support";
      }
      return;
    }
    blocks.push({ x, y, z, blockName, paletteRole: "support" });
    blockIndexByCoord.set(key, blocks.length - 1);
  };

  for (const y of [...platformYs].sort((a, b) => a - b)) {
    for (let x = 0; x < MAP_SIZE; x += 1) {
      for (let z = 0; z < MAP_SIZE; z += 1) {
        upsertBlock(x, y, z, CRUBTECH_PLATFORM_BLOCK_NAME);
      }
    }
  }

  if (waterShadeByCoord.size === 0) return;

  for (const shade of [Shade.Light, Shade.Flat, Shade.Dark] as const) {
    const y = shadeLayerYs[shade];
    for (let x = 0; x < MAP_SIZE; x += 1) {
      for (let z = 0; z < MAP_SIZE; z += 1) {
        const blockName = waterShadeByCoord.get(x * MAP_SIZE + z) === shade
          ? CRUBTECH_WATERLOGGED_GLASS_PANE_BLOCK_NAME
          : CRUBTECH_GLASS_PANE_BLOCK_NAME;
        upsertBlock(x, y, z, blockName, true);
      }
    }
  }

  const appendCatcher = (waterShade: Shade.Light | Shade.Flat, catcherDrop: number) => {
    const waterY = shadeLayerYs[waterShade];
    const catcherPaneY = waterY - catcherDrop;
    const catcherChainY = catcherPaneY - 1;
    for (let x = 0; x < MAP_SIZE; x += 1) {
      for (let z = 0; z < MAP_SIZE; z += 1) {
        upsertBlock(x, catcherPaneY, z, CRUBTECH_WATERLOGGED_GLASS_PANE_BLOCK_NAME, true);
        upsertBlock(x, catcherChainY, z, CRUBTECH_CATCHER_CHAIN_BLOCK_NAME, true);
      }
    }
    for (const [coord, shade] of waterShadeByCoord) {
      if (shade !== waterShade) continue;
      const x = Math.floor(coord / MAP_SIZE), z = coord % MAP_SIZE;
      for (let y = waterY - 1; y > catcherPaneY; y -= 1) {
        upsertBlock(x, y, z, CRUBTECH_FALLING_WATER_BLOCK_NAME, true);
      }
    }
  };
  appendCatcher(Shade.Light, 2);
  appendCatcher(Shade.Flat, 5);
}

async function writeExportBlocksToNbt(
  blocks: PaletteSourceBlock[],
  options: ExportOptions,
): Promise<Uint8Array> {
  const { sizeX, sizeY, sizeZ } = normalizeAndMeasure(blocks, options);
  const version = options.minecraftVersion ?? DEFAULT_MINECRAFT_VERSION;
  const dataVersion = MINECRAFT_VERSIONS[version].dataVersion;
  const { paletteBlockIds, stateBlocks } = buildStructurePaletteStateEntries(
    blocks,
    options.collapseDuplicatePaletteStates !== false,
    dataVersion,
  );
  for (const block of paletteBlockIds) {
    if (!isBlockAvailable(block, dataVersion)) {
      throw new Error(options.blockUnavailableMessage?.(block, version) ?? `${block} is unavailable in Minecraft ${version}`);
    }
  }
  return gzipCompress(writeStructureNbt(stateBlocks, paletteBlockIds, sizeX, sizeY, sizeZ, dataVersion, DEFAULT_NBT_AUTHOR));
}

async function buildSplitEntries(
  parts: PaletteSourceBlock[][],
  options: ExportOptions,
  names: [string, string],
): Promise<NbtExportEntry[]> {
  const [firstData, secondData] = await Promise.all([
    writeExportBlocksToNbt(parts[0] ?? [], options),
    writeExportBlocksToNbt(parts[1] ?? [], options),
  ]);
  return [
    { name: `${options.baseName}-${names[0]}.nbt`, data: firstData },
    { name: `${options.baseName}-${names[1]}.nbt`, data: secondData },
  ];
}

function getLoadSpotMarkers(shape: GeneratedShape, options: ExportOptions) {
  const markers = buildSuppressLoadSpotMarkers(shape, options.buildMode, options.suppressStepDirection, {
    markSuppressLoadSpotsInSchematic: options.markSuppressLoadSpotsInSchematic,
    suppressLoadSpotMarkerBlock: options.suppressLoadSpotMarkerBlock,
    crubTech: options.crubTech,
    suppressCenterOut: options.suppressCenterOut,
    keepSuppressExtras: options.keepSuppressExtras,
    suppress2LayerLatePairY: options.suppress2LayerLatePairY,
  });
  // A marker among the build's columns follows their slope.
  const slope = getWestEastSlope(options);
  if (slope) for (const marker of markers) if (marker.z >= -1 && marker.z < MAP_SIZE) marker.y += slope(marker.x);
  return markers;
}

function assembleCombinedExportBlocks(
  shape: GeneratedShape,
  parts: PaletteSourceBlock[][],
  options: ExportOptions,
): PaletteSourceBlock[] {
  const blocks = parts.flat();
  appendCrubTechPlatformBlocks(blocks, shape, options);
  for (const marker of getLoadSpotMarkers(shape, options)) blocks.push(marker);
  return blocks;
}

async function buildSingleEntry(
  shape: GeneratedShape,
  parts: PaletteSourceBlock[][],
  options: ExportOptions,
): Promise<NbtExportEntry> {
  return {
    name: `${options.baseName}.nbt`,
    data: await writeExportBlocksToNbt(assembleCombinedExportBlocks(shape, parts, options), options),
  };
}

// Callers:
// - src/Index.tsx
// - src/api/generateTile.ts
export async function convertToNbtEntries(
  shape: GeneratedShape,
  options: ExportOptions,
): Promise<NbtExportEntry[]> {
  const parts = materializeShapeParts(shape, options);
  for (const partBlocks of parts) applyWestEastSlope(partBlocks, options);
  if (shape.splitExportNames) return buildSplitEntries(parts, options, shape.splitExportNames);
  return [await buildSingleEntry(shape, parts, options)];
}

// Tallest exported NBT, including supports, environmental blocks, platforms and markers.
// Callers:
// - src/Index.tsx
export function getExportHeight(shape: GeneratedShape, options: ExportOptions): number {
  // Phase files, clearance markers and CrubTech platforms are measured from the blocks themselves.
  if (shape.splitExportNames || options.keepSuppressExtras || (options.crubTech && isCrubTechBuildMode(options.buildMode))) {
    const parts = materializeShapeParts(shape, options);
    for (const blocks of parts) applyWestEastSlope(blocks, options);
    const files = shape.splitExportNames ? parts.slice(0, 2) : [assembleCombinedExportBlocks(shape, parts, options)];
    let height = 1;
    for (const blocks of files) {
      let min = Infinity, max = -Infinity;
      for (const block of blocks) {
        min = Math.min(min, block.y);
        max = Math.max(max, block.y);
      }
      height = Math.max(height, max - min + 1);
    }
    return height;
  }
  // Same blocks as materializePart(), without building them: a large joined map has millions.
  const slope = getWestEastSlope(options);
  const resolver = createShapeResolver(options, buildFillerAssignmentMap(options.fillerAssignments));
  let min = Infinity, max = -Infinity;
  for (const part of shape.parts) {
    for (const [coord, cell] of part.cells) {
      if (!isShapeColorCell(cell) || !resolver.color(cell)) continue;
      const [x, baseY] = parseShapeCoordKey(coord);
      const y = baseY + (slope?.(x) ?? 0);
      if (y < min) min = y;
      if (y > max) max = y;
    }
    if (options.fillerAssignments.length === 0) continue;
    const supportFloorYs = options.applySupportFloorYs ? part.supportFloorYs : NO_SUPPORT_FLOORS;
    for (const [coord, cell] of part.cells) {
      if (!isShapeFillerCell(cell)) continue;
      const [x, baseY, z] = parseShapeCoordKey(coord);
      const y = baseY + (slope?.(x) ?? 0);
      // Resolving a filler is the costly step, and only one outside the range can extend it.
      if ((y >= min && y <= max) || !isWithinShapeBounds({ x, y: baseY, z }, part.bounds, supportFloorYs)
        || !resolver.filler(part, coord, cell)?.blockName) continue;
      if (y < min) min = y;
      if (y > max) max = y;
    }
  }
  for (const marker of getLoadSpotMarkers(shape, options)) {
    if (marker.y < min) min = marker.y;
    if (marker.y > max) max = marker.y;
  }
  return max < min ? 1 : max - min + 1;
}

// Predicts how many section .nbt files convertToCrubTechLayerSplitNbtEntries() emits for one tile.
// Callers:
// - src/Index.tsx
export function getCrubTechLayerSplitSectionCount(buildMode: BuildMode, hasWater: boolean): number {
  return 2 + (buildMode === BuildMode.Suppress2LayerLatePairs ? 1 : 0) + (hasWater ? 1 : 0);
}

// Splits a CrubTech schematic into per-layer sections along the platform Y bands:
// the bottom platform and everything below it form the water assembly, each block
// layer starts just above its platform, and the late-pairs band (platform, pairs,
// and signal lamps) starts at the late platform.
// Callers:
// - src/Index.tsx
// - src/api/generateTile.ts
export async function convertToCrubTechLayerSplitNbtEntries(
  shape: GeneratedShape,
  options: ExportOptions,
): Promise<NbtExportEntry[]> {
  if (options.crubTech !== true || !isCrubTechBuildMode(options.buildMode)) {
    throw new Error(`Layer-split export requires an active CrubTech build mode: ${options.buildMode}`);
  }

  const blocks = assembleCombinedExportBlocks(shape, materializeShapeParts(shape, options), options);
  const platformYs = [...new Set(shape.parts.flatMap(part => [...part.supportFloorYs]))].sort((a, b) => a - b);
  const bottomPlatformY = platformYs[0] ?? -1;
  const upperPlatformY = platformYs[1] ?? bottomPlatformY + 1;
  const latePlatformY = options.buildMode === BuildMode.Suppress2LayerLatePairs
    ? platformYs[2] ?? (options.suppress2LayerLatePairY !== undefined ? options.suppress2LayerLatePairY - 1 : undefined)
    : undefined;

  const layer1Blocks: PaletteSourceBlock[] = [];
  const layer2Blocks: PaletteSourceBlock[] = [];
  const latePairBlocks: PaletteSourceBlock[] = [];
  const waterBlocks: PaletteSourceBlock[] = [];
  for (const block of blocks) {
    if (block.y <= bottomPlatformY) waterBlocks.push(block);
    else if (block.y < upperPlatformY) layer1Blocks.push(block);
    else if (latePlatformY !== undefined && block.y >= latePlatformY) latePairBlocks.push(block);
    else layer2Blocks.push(block);
  }

  const sections: [sectionName: string, sectionBlocks: PaletteSourceBlock[]][] = [
    ["1", layer1Blocks],
    ["2", layer2Blocks],
  ];
  if (latePlatformY !== undefined) sections.push(["late_pairs", latePairBlocks]);
  if (waterBlocks.length > 0) sections.push(["water", waterBlocks]);

  return Promise.all(sections.map(async ([sectionName, sectionBlocks]) => ({
    name: `${options.baseName}-${sectionName}.nbt`,
    data: await writeExportBlocksToNbt(sectionBlocks, options),
  })));
}

export async function convertToNbt(
  shape: GeneratedShape,
  options: ExportOptions,
): Promise<{ data: Uint8Array; isZip: boolean }> {
  const entries = await convertToNbtEntries(shape, options);
  if (entries.length === 1) return { data: entries[0].data, isZip: false };
  return { data: createZip(entries), isZip: true };
}
