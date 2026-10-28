import assert from "node:assert/strict";
import { gunzipSync } from "node:zlib";
import { generateShapeMap } from "@/lib/shapeGeneration";
import { convertToNbtEntries, getExportHeight } from "@/lib/nbtExport";
import { mergeWaterStats, resolveTileWaterSetting } from "@/lib/generationPolicy";
import { getColorRefKey } from "@/lib/colorRefs";
import { parseShapeCoordKey, toShapeCoordKey } from "@/lib/shapeModel";
import { BuildMode, FillerRole, SuppressStepDirection } from "@/types/conversion";
import { Shade, type ColorGrid } from "@/types/color";
import { TRANSPARENT_COLOR, isTransparentColor, isWaterColor } from "@/utils/color";
import type { GeneratedShape } from "@/types/shape";

const modes = [BuildMode.StaircaseNorthline, BuildMode.StaircaseSouthline, BuildMode.StaircaseClassic,
  BuildMode.StaircaseValley, BuildMode.StaircaseGroup, BuildMode.StaircaseParty];
const options = { layerGap: 0, collapseStaircaseModes: false, selectedStepDirection: SuppressStepDirection.EastToWest };
function generate(grid: ColorGrid, mode: BuildMode, partyMinHeight = false) {
  return generateShapeMap(grid, undefined, grid.some(col => col.some(isWaterColor)), grid.some(col => col.some(isTransparentColor)), false,
    { ...options, selectedMode: mode, partyMinHeight })[mode]!;
}
function assertShading(grid: ColorGrid, shape: GeneratedShape) {
  assert(shape);
  const tops = new Map<string, number>();
  const water = new Map<string, number>();
  for (const part of shape.parts) for (const [coord, cell] of part.cells) {
    if (!Array.isArray(cell) && !cell.isCustom && cell.id === 0) continue;
    const [x, y, z] = parseShapeCoordKey(coord);
    if (Array.isArray(cell) && !cell.some(role => [FillerRole.ShadeNorthRow, FillerRole.ShadeSuppress,
      FillerRole.ShadeVoidDominant, FillerRole.ShadeVoidRecessive].includes(role))) continue;
    const key = `${x},${z}`;
    tops.set(key, Math.max(tops.get(key) ?? -Infinity, y));
    if (!Array.isArray(cell) && !cell.isCustom && cell.id === 12) water.set(key, (water.get(key) ?? 0) + 1);
  }
  for (let x = 0; x < grid.length; ++x) for (let z = 0; z < grid[x].length; ++z) {
    const color = grid[x][z];
    if (isTransparentColor(color)) continue;
    const key = `${x},${z}`, y = tops.get(key);
    assert.notEqual(y, undefined, `Missing pixel ${key}`);
    if (isWaterColor(color)) {
      const recessive = (x + z) % 2 === 0;
      assert.equal(water.get(key), color.shade === Shade.Light ? 1 : color.shade === Shade.Flat ? (recessive ? 5 : 3) : (recessive ? 10 : 7));
    } else {
      const north = tops.get(`${x},${z - 1}`);
      if (north === undefined) { assert.equal(color.shade, Shade.Light); continue; }
      assert.equal(Math.sign(y! - north), color.shade - Shade.Flat, `Wrong shade at ${key}`);
    }
  }
}
// Three tiles deep: shading runs north to south across two seams.
const grid: ColorGrid = Array.from({ length: 128 }, (_, x) => Array.from({ length: 384 }, (_, z) => {
  if ((x * 7 + z * 11) % 97 === 0) return TRANSPARENT_COLOR;
  return { id: (x * 3 + z) % 31 === 0 ? 12 : 11, isCustom: false, shade: (x * 13 + z * 17) % 3 as Shade };
}));
for (const mode of modes) {
  assertShading(grid, generate(grid, mode));
  console.log(`Joined shading: ${mode}`);
}
assertShading(grid, generate(grid, BuildMode.StaircaseParty, true));
const sparse: ColorGrid = Array.from({ length: 256 }, (_, x) => Array.from({ length: 384 }, (_, z) =>
  x < 4 && z < 4 ? { id: 11, isCustom: false, shade: (x + z) % 3 as Shade } : TRANSPARENT_COLOR));
for (const mode of modes) assertShading(sparse, generate(sparse, mode, true));
// Fillers beside the outermost content stay in a combined build: its bounds span every column.
assert.equal(generate(sparse, BuildMode.StaircaseClassic).parts[0].bounds.maxX, 255);
for (const mode of [BuildMode.StaircaseNorthline, BuildMode.StaircaseParty]) {
  assertShading(grid, generateShapeMap(grid, undefined, true, true, false, {
    ...options, selectedMode: mode, waterSetting: { kind: "top-aligned" }, includeTransparentBlocks: true, partyMinHeight: true,
  })[mode]!);
  console.log(`Joined ${mode}: top-aligned water`);
}

// Repeated low/high runs need exactly five levels, regardless of tile boundaries.
const waves: ColorGrid = Array.from({ length: 128 }, () => Array.from({ length: 256 }, (_, z) => ({
  id: 11, isCustom: false, shade: z % 8 < 4 ? Shade.Light : Shade.Dark,
})));
const compact = generate(waves, BuildMode.StaircaseParty, true);
assertShading(waves, compact);
assert.equal(compact.parts[0].bounds.maxY - compact.parts[0].bounds.minY, 4);
const wide = generate(waves, BuildMode.StaircaseParty);
assert(wide.parts[0].bounds.maxY - wide.parts[0].bounds.minY > 128);

const full: ColorGrid = Array.from({ length: 256 }, () => Array.from({ length: 256 }, () => ({ id: 11, isCustom: false, shade: Shade.Light })));
const fullShape = generate(full, BuildMode.StaircaseNorthline);
assertShading(full, fullShape);
const exportOptions = {
  selectedBlocks: { 11: "stone" }, selectedBlocksCustom: {}, customColors: [], minecraftVersion: "1.21.4" as const,
  fillerAssignments: [], applySupportFloorYs: true, baseName: "joined", buildMode: BuildMode.StaircaseNorthline,
  suppressStepDirection: SuppressStepDirection.EastToWest, footprint: { width: 256, depth: 256 },
};
assert.equal(getExportHeight(fullShape, exportOptions), 256);
const entries = await convertToNbtEntries(fullShape, exportOptions);
assert.equal(entries.length, 1);
const nbt = gunzipSync(entries[0].data);
const size = nbt.indexOf(Buffer.from("size")) + 4;
assert.equal(nbt[size], 3);
assert.equal(nbt.readInt32BE(size + 1), 3);
assert.deepEqual([5, 9, 13].map(offset => nbt.readInt32BE(size + offset)), [256, 256, 256]);
for (const x of [0, 127, 128, 4095]) for (const y of [-4096, 0, 4096, 64000]) for (const z of [-1, 127, 128, 4095]) {
  assert.deepEqual(parseShapeCoordKey(toShapeCoordKey(x, y, z)), [x, y, z]);
}
// Tiles built as one share one water policy: a deep shade in any of them, over land that is flat in all of them.
const waterStats = (shade: Shade, hasOnlyFlatLand = true) => ({
  usedShadesByColorKey: new Map([[getColorRefKey({ id: 12, isCustom: false }), new Set([shade])]]), hasOnlyFlatLand,
});
const mergedWater = (...tiles: ReturnType<typeof waterStats>[]) =>
  resolveTileWaterSetting(mergeWaterStats(tiles), BuildMode.StaircaseClassic, false, false, false, [3, 2, 1]);
assert.deepEqual(mergedWater(waterStats(Shade.Light), waterStats(Shade.Dark)), { kind: "top-aligned" });
assert.equal(mergedWater(waterStats(Shade.Light), waterStats(Shade.Dark, false)), undefined);
console.log("Joined staircase, compact Party, export dimensions and coordinate checks passed.");
