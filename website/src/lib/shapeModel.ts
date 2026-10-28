/**
 * Public API:
 * - isShapeColorCell()
 * - isShapeFillerCell()
 * - toShapeCoordKey()
 * - parseShapeCoordKey()
 * - NO_SUPPORT_FLOORS
 * - isWithinShapeBounds()
 * - resolveShapeColorBlockName()
 * - resolveShapeFiller()
 * - createShapeResolver()
 *
 * Callers:
 * - src/lib/nbtExport.ts
 * - src/lib/placementWarnings.ts
 * - src/lib/previewImageEdits.ts
 * - src/lib/shapeAnalysis.ts
 * - src/lib/shapeBlocksStaircase.ts
 * - src/lib/shapeBlocksSuppress.ts
 * - src/lib/shapeGeneration.ts
 * - src/lib/suppressClearance.ts
 * - src/lib/suppressLoadMarkers.ts
 * - src/lib/tileGeometryJoined.ts
 */
import { FRAGILE_SUPPORT_RULES, isFragileBlock } from "@/data/blockFragility";
import { MINECRAFT_VERSIONS } from "@/data/minecraftVersions";
import { DEFAULT_CORAL_SUPPORT_BLOCK, DEFAULT_SUPPORT_FILLER_BLOCK } from "@/data/defaultSettings";
import { canSupportBlock } from "./blockSupport";
import { isCoralSupportValid, resolveAssignedFillerName } from "@/lib/fillerRules";
import { FillerRole } from "@/types/conversion";
import { type ShapeCell, type ShapeColorRef, type ShapeCoordKey, type ShapePart } from "@/types/shape";
import { MAP_SIZE } from "@/utils/color";
import { normalizeBlockId, resolveAssignedColorBlock, resolveExportBlockName, type ColorBlockSelections } from "@/lib/blockId";

// Callers:
// - src/lib/nbtExport.ts
// - src/lib/placementWarnings.ts
//
// The block a color cell places: its assigned block, or for filler-role cells the
// filler assignment, with the same validity rules as filler cells.
export function resolveShapeColorBlockName(
  color: ShapeColorRef,
  selections: ColorBlockSelections,
  fillerAssignments?: ReadonlyMap<FillerRole, string>,
): string | null {
  if (color.fillerRole) return fillerAssignments ? resolveAssignedFillerName(fillerAssignments, color.fillerRole) : null;
  const block = resolveAssignedColorBlock(color, selections);
  return block ? resolveExportBlockName(block) : null;
}

const SUBSTITUTABLE_SUPPORTS = new Set([FillerRole.SupportAll, FillerRole.SupportFragile, FillerRole.StairStep, FillerRole.SupportWaterSidesCovered]);

type ShapeFiller = { role: FillerRole; blockName: string | null; constrainedBlock: string | null };

// The filler that a cell with these roles places.
// Whether the block it holds up is looked at depends on the roles and assignments alone, not on that block.
function pickShapeFiller(
  roles: readonly FillerRole[],
  options: ColorBlockSelections,
  assignments: Map<FillerRole, string>,
  getSupported: () => string | null,
): ShapeFiller | null {
  // Looked up at most once: what a support here holds up.
  let above: string | null | undefined;
  const supported = () => above === undefined ? above = getSupported() : above;
  let role: FillerRole | undefined;
  let blockName: string | null = null;
  // First placed assignment wins. If none place a block, retain the first unfilled requirement.
  for (const candidate of assignments.keys()) {
    if (!roles.includes(candidate)) continue;
    // Fragile-only supports go under fragile blocks.
    if (candidate === FillerRole.SupportFragile && !isFragileBlock(supported() ?? "")) continue;
    const name = resolveAssignedFillerName(assignments, candidate);
    if (name) {
      role = candidate;
      blockName = name;
      break;
    }
    role ??= candidate;
  }
  if (role === undefined) return null;
  const coral = role === FillerRole.CoralSupport || role === FillerRole.StairStep && roles.includes(FillerRole.CoralSupport);
  if (options.autoPickSupports && coral && (!blockName || !isCoralSupportValid(blockName))) {
    role = FillerRole.CoralSupport;
    blockName = resolveExportBlockName(DEFAULT_CORAL_SUPPORT_BLOCK);
  }
  // CrubTech and shading roles keep their own assignments.
  const held = SUBSTITUTABLE_SUPPORTS.has(role) ? supported() : null;
  const constrainedBlock = held && isFragileBlock(held) ? normalizeBlockId(held) : null;
  if (options.autoPickSupports && held && constrainedBlock) {
    const version = options.minecraftVersion && MINECRAFT_VERSIONS[options.minecraftVersion].dataVersion;
    if (!blockName || !canSupportBlock(blockName, held, version)) {
      const replacement = FRAGILE_SUPPORT_RULES.get(constrainedBlock)?.replacementBlock ?? DEFAULT_SUPPORT_FILLER_BLOCK;
      if (canSupportBlock(replacement, held, version)) blockName = resolveExportBlockName(replacement);
    }
  }
  return { role, blockName, constrainedBlock };
}

// Callers:
// - src/lib/nbtExport.ts
export function resolveShapeFiller(
  part: ShapePart,
  coord: number,
  roles: readonly FillerRole[],
  options: ColorBlockSelections,
  assignments: Map<FillerRole, string>,
): ShapeFiller | null {
  return pickShapeFiller(roles, options, assignments, () => getSupportedBlockAbove(part, coord, options, assignments));
}

// Callers:
// - src/lib/nbtExport.ts
// - src/lib/placementWarnings.ts
// - src/lib/previewImageEdits.ts
// - src/lib/shapeAnalysis.ts
// - src/lib/suppressLoadMarkers.ts
export function isShapeColorCell(cell: ShapeCell): cell is ShapeColorRef {
  return !Array.isArray(cell);
}

// Callers:
// - src/lib/nbtExport.ts
// - src/lib/shapeAnalysis.ts
export function isShapeFillerCell(cell: ShapeCell): cell is FillerRole[] {
  return Array.isArray(cell);
}

const SHAPE_COORD_Z_OFFSET = 256;
// Room for joined staircase maps; keys remain exact integers for X < 4096.
const SHAPE_COORD_Y_OFFSET = 65536;
const SHAPE_COORD_Z_SIZE = 65536;
const SHAPE_COORD_Y_SIZE = 131072;

// Callers:
// - src/lib/nbtExport.ts
// - src/lib/placementWarnings.ts
// - src/lib/previewImageEdits.ts
// - src/lib/shapeAnalysis.ts
// - src/lib/shapeBlocksStaircase.ts
// - src/lib/shapeBlocksSuppress.ts
// - src/lib/shapeGeneration.ts
// - src/lib/suppressClearance.ts
// - src/lib/tileGeometryJoined.ts
export function toShapeCoordKey(x: number, y: number, z: number): ShapeCoordKey {
  return ((x + 1) * SHAPE_COORD_Y_SIZE + (y + SHAPE_COORD_Y_OFFSET)) * SHAPE_COORD_Z_SIZE + (z + SHAPE_COORD_Z_OFFSET);
}

// Callers:
// - src/lib/nbtExport.ts
// - src/lib/placementWarnings.ts
// - src/lib/previewImageEdits.ts
// - src/lib/shapeAnalysis.ts
// - src/lib/shapeBlocksSuppress.ts
// - src/lib/shapeGeneration.ts
// - src/lib/suppressLoadMarkers.ts
// - src/lib/tileGeometryJoined.ts
export function parseShapeCoordKey(key: ShapeCoordKey): [number, number, number] {
  const z = (key % SHAPE_COORD_Z_SIZE) - SHAPE_COORD_Z_OFFSET;
  const yBlock = Math.floor(key / SHAPE_COORD_Z_SIZE);
  const y = (yBlock % SHAPE_COORD_Y_SIZE) - SHAPE_COORD_Y_OFFSET;
  const x = Math.floor(yBlock / SHAPE_COORD_Y_SIZE) - 1;
  return [x, y, z];
}

function getSupportedBlockAbove(
  part: ShapePart,
  coord: number,
  options: ColorBlockSelections,
  fillerAssignments: Map<FillerRole, string>,
): string | null {
  // One Y step spans the packed Z range; no coordinate decoding is needed.
  const above = part.cells.get(coord + SHAPE_COORD_Z_SIZE);
  if (!above) return null;
  if (isShapeColorCell(above)) return resolveShapeColorBlockName(above, options, fillerAssignments);
  return pickAssignedFillerName(above, fillerAssignments);
}

function pickAssignedFillerName(roles: readonly FillerRole[], fillerAssignments: Map<FillerRole, string>): string | null {
  // Assignment order also determines which filler wins during export.
  for (const role of fillerAssignments.keys()) {
    if (!roles.includes(role)) continue;
    const block = resolveAssignedFillerName(fillerAssignments, role);
    if (block) return block;
  }
  return null;
}

const ROLE_BITS = Object.fromEntries(Object.values(FillerRole).map((role, bit) => [role, 1 << bit])) as Record<FillerRole, number>;

// Callers:
// - src/lib/placementWarnings.ts
// - src/lib/shapeAnalysis.ts
//
// The functions above, for every cell of a shape under one set of selections and assignments.
// A shape has thousands of cells but few colors and few sets of roles, so each is resolved once.
// Results are shared: read only.
export function createShapeResolver(options: ColorBlockSelections, assignments: Map<FillerRole, string>) {
  const colorNames = new Map<number, string | null>();
  const roleNames = new Map<FillerRole, string | null>();
  // By set of roles. A set whose filler depends on the block it holds up is resolved for each such block.
  const assignedNames = new Map<number, string | null>();
  const fillers = new Map<number, ShapeFiller | null>();
  const fillersByHeld = new Map<number, Map<string | null, ShapeFiller | null>>();
  const getMask = (roles: readonly FillerRole[]) => {
    let mask = 0;
    for (let i = 0; i < roles.length; ++i) mask |= ROLE_BITS[roles[i]];
    return mask;
  };
  // resolveShapeColorBlockName()
  const color = (cell: ShapeColorRef): string | null => {
    const role = cell.fillerRole;
    if (role) {
      let name = roleNames.get(role);
      if (name === undefined) roleNames.set(role, name = resolveAssignedFillerName(assignments, role));
      return name;
    }
    const key = cell.id * 2 + +cell.isCustom;
    let name = colorNames.get(key);
    if (name === undefined) colorNames.set(key, name = resolveShapeColorBlockName(cell, options));
    return name;
  };
  // The block that a support at this position holds up.
  const held = (part: ShapePart, coord: number): string | null => {
    const above = part.cells.get(coord + SHAPE_COORD_Z_SIZE);
    if (!above) return null;
    if (isShapeColorCell(above)) return color(above);
    const mask = getMask(above);
    let name = assignedNames.get(mask);
    if (name === undefined) assignedNames.set(mask, name = pickAssignedFillerName(above, assignments));
    return name;
  };
  // resolveShapeFiller()
  const filler = (part: ShapePart, coord: number, roles: readonly FillerRole[]): ShapeFiller | null => {
    const mask = getMask(roles);
    const byHeld = fillersByHeld.get(mask);
    if (byHeld) {
      const above = held(part, coord);
      let found = byHeld.get(above);
      if (found === undefined) byHeld.set(above, found = pickShapeFiller(roles, options, assignments, () => above));
      return found;
    }
    let found = fillers.get(mask);
    if (found !== undefined) return found;
    let above: string | null | undefined;
    found = pickShapeFiller(roles, options, assignments, () => above = held(part, coord));
    if (above === undefined) fillers.set(mask, found);
    else fillersByHeld.set(mask, new Map([[above, found]]));
    return found;
  };
  // The actual export of a cell, including omitted floors, optional supports and soil overrides.
  const exported = (part: ShapePart, coord: number, cell: ShapeCell, assumeFloor: boolean): string => {
    if (isShapeColorCell(cell)) return color(cell) ?? "";
    const [x, y, z] = parseShapeCoordKey(coord);
    if (!isWithinShapeBounds({ x, y, z }, part.bounds, assumeFloor ? part.supportFloorYs : NO_SUPPORT_FLOORS)) return "";
    return filler(part, coord, cell)?.blockName ?? "";
  };
  return { color, held, filler, exported };
}

// Callers:
// - src/lib/nbtExport.ts
// - src/lib/shapeAnalysis.ts
// - src/lib/shapeGeneration.ts
export const NO_SUPPORT_FLOORS: ReadonlySet<number> = new Set<number>();

// Callers:
// - src/lib/nbtExport.ts
// - src/lib/shapeAnalysis.ts
export function isWithinShapeBounds(
  candidate: { x: number; y: number; z: number },
  bounds: ShapePart["bounds"],
  supportFloorYs: ReadonlySet<number>,
): boolean {
  if (candidate.x < 0 || candidate.x > (bounds.maxX ?? MAP_SIZE - 1)) return false;
  if (candidate.z < bounds.minZ || candidate.z > bounds.maxZ) return false;
  if (supportFloorYs.has(candidate.y)) return false;
  return true;
}
