import assert from "node:assert/strict";
import { gunzipSync } from "node:zlib";
import { getExportHeight, convertToNbtEntries } from "@/lib/nbtExport";
import { generateShapeMap } from "@/lib/shapeGeneration";
import { toShapeCoordKey } from "@/lib/shapeModel";
import { BuildMode, FillerRole, SuppressStepDirection } from "@/types/conversion";
import { ShapePartType, type GeneratedShape } from "@/types/shape";
import { Shade, type ColorGrid } from "@/types/color";

const defaults: Parameters<typeof getExportHeight>[1] = {
  selectedBlocks: { 11: "stone", 12: "water" }, selectedBlocksCustom: {}, customColors: [],
  fillerAssignments: [{ role: FillerRole.ShadeNorthRow, block: "stone" }],
  applySupportFloorYs: true, baseName: "height", buildMode: BuildMode.StaircaseNorthline,
  suppressStepDirection: SuppressStepDirection.EastToWest,
};
let checked = 0;
async function check(shape: GeneratedShape, options = defaults, expected?: number) {
  const entries = await convertToNbtEntries(shape, options);
  const heights = entries.map(entry => {
    const nbt = gunzipSync(entry.data);
    const offset = nbt.indexOf(Buffer.from("size")) + 4;
    assert.equal(nbt[offset], 3);
    assert.equal(nbt.readInt32BE(offset + 1), 3);
    return nbt.readInt32BE(offset + 9);
  });
  const height = getExportHeight(shape, options);
  assert.equal(height, Math.max(...heights));
  if (expected !== undefined) assert.equal(height, expected);
  ++checked;
}
function simpleShape(ys: number[][], split = false): GeneratedShape {
  return { partType: ShapePartType.SingleColumn, splitExportNames: split ? ["a", "b"] : null,
    suppressedTransparentVsCollisionCount: 0,
    parts: ys.map(values => ({
      cells: new Map(values.map((y, x) => [toShapeCoordKey(x, y, 0), { id: 11, isCustom: false }])),
      bounds: { minY: -20, maxY: 100, minZ: -1, maxZ: 127 }, supportFloorYs: new Set<number>(),
    })),
  };
}
await check(simpleShape([[]]), defaults, 1);
await check(simpleShape([[-10, -8]]), defaults, 3);
await check(simpleShape([[20, 21], [50, 53]], true), defaults, 4);
await check(simpleShape([[20, 21], [50, 53]]), defaults, 34);

const grid: ColorGrid = Array.from({ length: 128 }, (_, x) => Array.from({ length: 128 }, (_, z) => ({
  id: x < 4 && z < 8 ? x === 0 ? 12 : 11 : 0, isCustom: false, shade: (x + z) % 3 as Shade,
})));
for (const buildMode of [BuildMode.StaircaseNorthline, BuildMode.SuppressStepChecker, BuildMode.Suppress2Layer,
  BuildMode.Suppress2LayerLatePairs, BuildMode.SuppressSplitChecker]) {
  const shape = generateShapeMap(grid, undefined, true, true, buildMode === BuildMode.Suppress2LayerLatePairs, {
    selectedMode: buildMode, layerGap: 14, suppress2LayerLatePairY: 16, collapseStaircaseModes: false,
    selectedStepDirection: SuppressStepDirection.EastToWest,
    waterSetting: { kind: "below-platform", drops: [10, 5, 1] },
  })[buildMode]!;
  assert(shape, buildMode);
  for (const crubTech of [false, true]) for (const markSuppressLoadSpotsInSchematic of [false, true]) {
    await check(shape, { ...defaults, buildMode, crubTech, markSuppressLoadSpotsInSchematic,
      suppressLoadSpotMarkerBlock: "jigsaw", suppress2LayerLatePairY: 16,
      westEastSlope: { run: 7, rise: 1 } });
  }
}
// Supports below the lowest color blocks and above the tallest must extend the measured range.
const stairs = generateShapeMap(grid, undefined, true, true, false, {
  selectedMode: BuildMode.StaircaseNorthline, layerGap: 0, collapseStaircaseModes: false, selectedStepDirection: SuppressStepDirection.EastToWest,
})[BuildMode.StaircaseNorthline]!;
for (const applySupportFloorYs of [false, true]) for (const westEastSlope of [undefined, { run: 1, rise: -2 }, { run: 5, rise: 3 }]) {
  for (const fillerAssignments of [[], defaults.fillerAssignments, [...defaults.fillerAssignments,
    { role: FillerRole.SupportAll, block: "cobblestone" }, { role: FillerRole.SupportWaterSides, block: "glass" }]]) {
    await check(stairs, { ...defaults, applySupportFloorYs, westEastSlope, fillerAssignments });
  }
}
console.log(`Export height: ${checked} NBT dimension comparisons passed, including split files, empty output, offsets, slopes, water, markers and CrubTech platforms.`);
