import assert from "node:assert/strict";
import { deflateRawSync } from "node:zlib";
import { BASE_COLORS } from "@/data/mapColors";
import { EXCLUDED_BLOCKS } from "@/data/mapColorsExcluded";
import { BLOCK_INTRODUCTIONS, MINECRAFT_VERSIONS } from "@/data/minecraftVersions";
import { BUILTIN_PRESET_NAMES, getBuiltinPreset } from "@/data/presets";
import { STORAGE_KEYS } from "@/data/storageKeys";
import { BuildMode, SuppressStepDirection } from "@/types/conversion";
import { SupportMode } from "@/types/ui";
import { encodeFullPreset, decodeFullPreset, loadPresets } from "@/lib/codecPreset";
import { decodeUrlParamBytes, encodeUrlParamBytes } from "@/lib/codecUrlParam";
import { decodeColorGrid, encodeColorGrid } from "@/lib/codecColorGrid";
import { resolveAssignedColorBlock } from "@/lib/blockId";
import { getMinecraftCatalog } from "@/lib/minecraftVersion";
import { Shade, type ColorGrid } from "@/types/color";
import { removeCustomColorBlock } from "@/utils/customColors";

type FullPreset = Parameters<typeof encodeFullPreset>[0];

const limit = 1024 * 1024;
const oversized = new Uint8Array(limit + 1);
assert.equal(await decodeUrlParamBytes(`r${Buffer.from(oversized).toString("base64url")}`), null);
assert.equal(await decodeUrlParamBytes(`z${deflateRawSync(oversized).toString("base64url")}`), null);
assert.equal(await decodeUrlParamBytes(`p${Buffer.from(Array.from({ length: Math.ceil((limit + 1) / 130) }, () => [255, 0]).flat()).toString("base64url")}`), null);
await assert.rejects(encodeUrlParamBytes(oversized));
assert.equal((await decodeUrlParamBytes(await encodeUrlParamBytes(new Uint8Array(limit))))?.length, limit);

// Fixed values make the wire fixture independent of changing application defaults.
const standard: FullPreset = {
  blockPreset: getBuiltinPreset("Fullblock")!,
  customColors: [], selectedBlocksCustom: {},
  supportFiller: "cobblestone", shadeFiller: "resin_block",
  growthCover: "tripwire",
  crubTechShadeBreakableFillerBlock: "moss_block", crubTechShadePushableFillerBlock: "resin_block",
  suppress2LayerLateFillerBlock: "slime_block", dominateVoidFillerBlock: "slime_block", recessiveVoidFillerBlock: "honey_block",
  supportMode: SupportMode.None, buildMode: BuildMode.StaircaseGroup,
  proPaletteSeed: false, mixSteps: true, buildAtWorldMinY: true, crubTech: false, westEastSlopeEnabled: false, suppressCenterOut: false, keepSuppressExtras: false,
  suppressStepDirection: SuppressStepDirection.EastToWest, vsFillerLoadSpotDirection: SuppressStepDirection.NorthToSouth,
  minecraftVersion: "26.2", suppress2LayerLatePairsGap: 1, layerGap: 5,
  lightWaterDrop: 0, flatWaterDrop: 2, darkWaterDrop: 4, westEastSlopeRun: 1, westEastSlopeRise: 0,
  partyMinHeight: false,
};

let roundTrips = 0;
const seenEscapes = new Set<string>();
async function roundTrip(preset: FullPreset): Promise<string> {
  const encoded = await encodeFullPreset(preset);
  assert.match(encoded, /^[rpz][A-Za-z0-9]+$/);
  for (const [escape] of encoded.matchAll(/Z[012]/g)) seenEscapes.add(escape);
  assert.equal(new URLSearchParams({ preset: encoded }).toString(), `preset=${encoded}`);
  assert.deepEqual(await decodeFullPreset(encoded), preset);
  ++roundTrips;
  return encoded;
}

// Display reordering must preserve normal/hidden selections and filler references.
const originalRows = BASE_COLORS.map(color => color.blocks);
const originalExcluded = EXCLUDED_BLOCKS.slice();
const hidden: FullPreset = { ...standard, blockPreset: {
  name: "Hidden", selectedBlocks: Object.fromEntries(EXCLUDED_BLOCKS.map((row, id) => [id, row.at(-1) ?? ""])),
}, supportFiller: "barrier", shadeFiller: "reinforced_deepslate" };
const standardUrl = await roundTrip(standard);
for (const growthCover of ["", "air", "glass"]) await roundTrip({ ...standard, growthCover });
const withFallbacks: FullPreset = { ...standard, blockPreset: {
  ...standard.blockPreset,
  selectedBlocks: { ...standard.blockPreset.selectedBlocks, 18: "yellow_wool_slab" },
  blockFallbacks: { 0: ["iron_chain"], 18: ["sulfur", "yellow_carpet", "example:yellow[custom=true]"] },
} };
// None explicitly disables the chain, so use a real preferred block for color 0.
withFallbacks.blockPreset.selectedBlocks[0] = "poplar_button[face=floor]";
const fallbackUrl = await roundTrip(withFallbacks);
for (const growthCover of ["", "glass"]) await roundTrip({ ...withFallbacks, growthCover });
console.log(`Fallback example: ${fallbackUrl.length} URL characters (including newer/custom literal blocks)`);
await roundTrip({ ...standard, blockPreset: {
  ...standard.blockPreset,
  blockFallbacks: Object.fromEntries(BASE_COLORS.flatMap((color, id) => {
    const preferred = standard.blockPreset.selectedBlocks[id];
    const choices = [...new Set([...color.blocks, ...EXCLUDED_BLOCKS[id]])].filter(block => block !== preferred);
    return preferred && choices.length ? [[id, choices]] : [];
  })),
} });
const hiddenUrl = await roundTrip(hidden);
try {
  BASE_COLORS.forEach((color, id) => {
    color.blocks = color.blocks.toReversed();
    EXCLUDED_BLOCKS[id] = EXCLUDED_BLOCKS[id].toReversed();
  });
  assert.equal(await encodeFullPreset(standard), standardUrl);
  assert.equal(await encodeFullPreset(hidden), hiddenUrl);
  assert.deepEqual(await decodeFullPreset(standardUrl), standard);
  assert.deepEqual(await decodeFullPreset(hiddenUrl), hidden);
  assert.deepEqual(await decodeFullPreset(fallbackUrl), withFallbacks);
  assert.equal(await encodeFullPreset(withFallbacks), fallbackUrl);
} finally {
  BASE_COLORS.forEach((color, id) => { color.blocks = originalRows[id]; EXCLUDED_BLOCKS[id] = originalExcluded[id]; });
}

// Previous mixed text/JSON codec, measured with these same explicit settings.
const oldLengths = [360, 304, 351, 389];
for (const [index, name] of BUILTIN_PRESET_NAMES.entries()) {
  const encoded = await roundTrip({ ...standard, blockPreset: getBuiltinPreset(name)! });
  assert(encoded.length < oldLengths[index] * 0.6, `${name}: unexpectedly long preset URL`);
  console.log(`${name}: ${oldLengths[index]} -> ${encoded.length} URL characters`);
}
// A user's preset may be named after an inherited object property.
for (const name of ["constructor", "toString", "__proto__"]) assert.equal(getBuiltinPreset(name), null);

const versions = Object.keys(MINECRAFT_VERSIONS) as FullPreset["minecraftVersion"][];
const savedVersions = await Promise.all(versions.flatMap(minecraftVersion => [standard, hidden].map(async preset => {
  const expected = { ...preset, minecraftVersion };
  return { expected, url: await roundTrip(expected) };
})));
for (const minecraftVersion of versions) {
  const expected = { ...withFallbacks, minecraftVersion };
  savedVersions.push({ expected, url: await roundTrip(expected) });
}
// Historical color rows use the same indexed catalog as their version's UI.
for (const minecraftVersion of versions) {
  const catalog = getMinecraftCatalog(MINECRAFT_VERSIONS[minecraftVersion].dataVersion);
  const displayOrder = structuredClone(catalog);
  for (const [id, row] of catalog.excluded.entries()) {
    for (const block of row.filter(block => block.endsWith("_shelf") || block === "pale_oak_sapling")) {
      const expected = { ...standard, minecraftVersion, blockPreset: {
        name: "Historical colors", selectedBlocks: { ...standard.blockPreset.selectedBlocks, [id]: block },
      } };
      const url = await roundTrip(expected);
      const bytes = await decodeUrlParamBytes(url.replace(/Z([012])/g, (_, digit) => "Z-_"[Number(digit)]));
      assert(!new TextDecoder().decode(bytes!).includes(block), `${minecraftVersion}: ${block} must use an index`);
      savedVersions.push({ expected, url });
    }
  }
  assert.deepEqual(catalog, displayOrder, "Preset sorting must not change cached UI order");
}
// Cover every indexed block, not just the built-in presets' selections.
for (const rows of [originalRows, originalExcluded]) {
  for (let option = 0; option < Math.max(...rows.map(row => row.length)); ++option) {
    const expected = { ...standard, minecraftVersion: versions.at(-1)!, blockPreset: {
      name: "Catalog coverage", selectedBlocks: Object.fromEntries(rows.map((row, id) => [id, row[option] ?? ""])),
    } };
    savedVersions.push({ expected, url: await roundTrip(expected) });
  }
}
// Simulate a site update inserting a new release's blocks throughout both lists.
// Also reverse their display order; test fresh lookups, versions and fillers.
const introductions = BLOCK_INTRODUCTIONS as [RegExp, number, string][];
const releases = MINECRAFT_VERSIONS as Record<string, { label: string; dataVersion: number }>;
const latestVersion = versions.at(-1)!;
const originalDataVersion = releases[latestVersion].dataVersion;
const futureDataVersion = originalDataVersion + 100;
try {
  introductions.push([/^future_insert_/, futureDataVersion, "Future"]);
  releases.future = { label: "Future", dataVersion: futureDataVersion };
  BASE_COLORS.forEach((color, id) => {
    const middle = Math.floor(color.blocks.length / 2);
    color.blocks = [`future_insert_normal_${id}`, ...color.blocks.slice(0, middle), `future_insert_middle_${id}`, ...color.blocks.slice(middle)].reverse();
    const hiddenMiddle = Math.floor(EXCLUDED_BLOCKS[id].length / 2);
    EXCLUDED_BLOCKS[id] = [`future_insert_hidden_${id}`, ...EXCLUDED_BLOCKS[id].slice(0, hiddenMiddle), `future_insert_hidden_middle_${id}`, ...EXCLUDED_BLOCKS[id].slice(hiddenMiddle)].reverse();
  });
  for (const { expected, url } of savedVersions) {
    assert.deepEqual(await decodeFullPreset(url), expected);
    assert.equal(await encodeFullPreset(expected), url);
  }
  await roundTrip({ ...standard, minecraftVersion: "future" as FullPreset["minecraftVersion"], blockPreset: {
    ...standard.blockPreset, selectedBlocks: { ...standard.blockPreset.selectedBlocks, 18: "future_insert_normal_18", 19: "future_insert_hidden_19" },
  }, supportFiller: "future_insert_middle_20", shadeFiller: "future_insert_hidden_21" });

  // A future release could instead extend the last UI range.
  // Its new endpoint must not change the availability cutoff recorded in an already-shared URL.
  delete releases.future;
  releases[latestVersion].dataVersion = futureDataVersion;
  for (const { expected, url } of savedVersions) assert.deepEqual(await decodeFullPreset(url), expected);
} finally {
  introductions.pop();
  delete releases.future;
  releases[latestVersion].dataVersion = originalDataVersion;
  BASE_COLORS.forEach((color, id) => { color.blocks = originalRows[id]; EXCLUDED_BLOCKS[id] = originalExcluded[id]; });
}

const directions = Object.values(SuppressStepDirection);
const integers = [0, 1, 127, 128, 16383, 16384, 2 ** 32, Number.MAX_SAFE_INTEGER];
let index = 0;
for (const buildMode of Object.values(BuildMode)) {
  for (const supportMode of Object.values(SupportMode)) {
    for (const minecraftVersion of versions) {
      const flags = index % 256;
      await roundTrip({
        ...standard, buildMode, supportMode, minecraftVersion,
        proPaletteSeed: !!(flags & 1), mixSteps: !!(flags & 2), buildAtWorldMinY: !!(flags & 4),
        crubTech: !!(flags & 8), westEastSlopeEnabled: !!(flags & 16), suppressCenterOut: !!(flags & 32),
        keepSuppressExtras: !!(flags & 64),
        suppressStepDirection: directions[index % 4], vsFillerLoadSpotDirection: directions[Math.floor(index / 4) % 4],
        layerGap: integers[index % integers.length], lightWaterDrop: 7, flatWaterDrop: 14, darkWaterDrop: 24,
        suppress2LayerLatePairsGap: 10, westEastSlopeRun: 128, westEastSlopeRise: index % 2 ? -16384 : 16384,
      });
      ++index;
    }
  }
}

// Cover all normal/hidden references, including version-limited states and fillers.
for (const rows of [BASE_COLORS.map(color => color.blocks), EXCLUDED_BLOCKS]) {
  for (let option = 0; option < Math.max(...rows.map(row => row.length)); ++option) {
    await roundTrip({ ...standard, minecraftVersion: latestVersion, blockPreset: {
      name: "Catalog", selectedBlocks: Object.fromEntries(rows.map((row, id) => [id, row[option] ?? ""])),
    }, supportFiller: rows.flat()[option] ?? "" });
  }
}

const custom: FullPreset = {
  ...standard,
  blockPreset: {
    name: "\uFEFFCustom | : , ; % \0 \u00e9 \u5730\u56fe \ud83c\udf0a",
    selectedBlocks: {
      ...standard.blockPreset.selectedBlocks,
      0: "glass_pane[east=true,west=true]", 11: "piston[facing=up]", 28: "example:ruby[axis=x,variant=red]",
    },
  },
  supportFiller: "example:support[a=b,c=d]", shadeFiller: "", crubTechShadeBreakableFillerBlock: "minecraft:air",
  customColors: [
    { r: 0, g: 127, b: 255, blocks: ["example:ruby", "example:ruby[axis=x,lit=true]"] },
    { r: 123, g: 45, b: 67, blocks: ["example:other"] },
    { r: 0, g: 0, b: 0, blocks: [] },
  ],
  selectedBlocksCustom: { 0: "example:ruby[axis=x,lit=true]", 1: "", 2: "" },
};
await roundTrip(custom);
// Custom choices have their own order/indices, unrelated to the vanilla catalog and its version filtering.
// Base-palette RGB extensions must keep both mappings.
const extended: FullPreset = { ...custom, blockPreset: {
  ...custom.blockPreset, selectedBlocks: { ...custom.blockPreset.selectedBlocks, 11: "example:stone[variant=rough,axis=x]" },
}, customColors: [...custom.customColors, {
  r: 112, g: 112, b: 112, blocks: ["example:stone[variant=rough,axis=x]", "example:stone[variant=smooth]"],
}], selectedBlocksCustom: { ...custom.selectedBlocksCustom, 3: "example:stone[variant=rough,axis=x]" } };
for (const minecraftVersion of versions) await roundTrip({ ...extended, minecraftVersion });
const extendedUrl = await encodeFullPreset(extended);
try {
  BASE_COLORS.forEach(color => { color.blocks = color.blocks.toReversed(); });
  EXCLUDED_BLOCKS.forEach((row, id) => { EXCLUDED_BLOCKS[id] = row.toReversed(); });
  assert.equal(await encodeFullPreset(extended), extendedUrl);
  assert.deepEqual(await decodeFullPreset(extendedUrl), extended);
} finally {
  BASE_COLORS.forEach((color, id) => { color.blocks = originalRows[id]; EXCLUDED_BLOCKS[id] = originalExcluded[id]; });
}
const manyCustom: FullPreset = { ...standard,
  customColors: Array.from({ length: 300 }, (_, id) => ({
    r: 1 + Math.floor(id / 256), g: id % 256, b: 149,
    blocks: Array.from({ length: id === 299 ? 130 : 2 }, (_, option) => `example:block_${id}[variant=${option}]`),
  })),
  selectedBlocksCustom: Object.fromEntries(Array.from({ length: 300 }, (_, id) => [id,
    id % 3 === 0 ? "" : `example:block_${id}[variant=${id === 299 ? 129 : 1}]`,
  ])),
};
await roundTrip(manyCustom);
// A mixed shared image must retain custom IDs above one-byte boundaries, all
// three shades, and the distinction between custom and ordinary map-color IDs.
const sharedGrid: ColorGrid = Array.from({ length: 128 }, (_, x) => Array.from({ length: 128 }, (_, z) => ({
  id: x % 2 ? 299 : 11, isCustom: x % 2 === 1, shade: [Shade.Dark, Shade.Flat, Shade.Light][z % 3],
})));
const decodedGrid = await decodeColorGrid(await encodeColorGrid(sharedGrid));
assert.deepEqual(decodedGrid, sharedGrid);
const decodedMany = await decodeFullPreset(await encodeFullPreset(manyCustom));
assert(decodedMany);
assert.equal(resolveAssignedColorBlock(decodedGrid![1][0], {
  selectedBlocks: decodedMany.blockPreset.selectedBlocks, customColors: decodedMany.customColors,
  selectedBlocksCustom: decodedMany.selectedBlocksCustom,
}), "example:block_299[variant=129]");
const removed = removeCustomColorBlock(extended.customColors, extended.selectedBlocksCustom, 1, "example:other");
const afterRemoval = { ...extended, customColors: [...removed.customColors], selectedBlocksCustom: removed.selectedBlocksCustom };
await roundTrip(afterRemoval);
assert.equal(afterRemoval.selectedBlocksCustom[2], extended.selectedBlocksCustom[3]);
assert.deepEqual(afterRemoval.customColors[2], extended.customColors[3]);
await roundTrip({ ...custom, blockPreset: { ...custom.blockPreset, name: "Long name ".repeat(1000) } });
await roundTrip({ ...standard, westEastSlopeRise: -(2 ** 52) });

// Only explicit shared fields are serialized, never stray device preferences.
assert.equal(await encodeFullPreset({ ...standard, autoFixInvalidColors: true, forceZ129: true } as FullPreset), await encodeFullPreset(standard));
const defaultSelection = { ...custom, selectedBlocksCustom: {} };
const decodedDefault = await decodeFullPreset(await encodeFullPreset(defaultSelection));
assert.deepEqual(decodedDefault?.selectedBlocksCustom, { 0: custom.customColors[0].blocks[0], 1: "example:other", 2: "" });

const raw = (bytes: Uint8Array) => `r${Buffer.from(bytes).toString("base64url").replace(/[Z_-]/g, char => `Z${"Z-_".indexOf(char)}`)}`;
// A simple all-empty fixture makes byte offsets explicit for corruption checks.
const empty: FullPreset = {
  ...standard,
  westEastSlopeRun: 0, // Legacy URL values still decode; the UI clamps them to 1.
  blockPreset: { name: "", selectedBlocks: Object.fromEntries(BASE_COLORS.map((_, id) => [id, ""])) },
  supportFiller: "", shadeFiller: "", crubTechShadeBreakableFillerBlock: "", crubTechShadePushableFillerBlock: "",
  suppress2LayerLateFillerBlock: "", dominateVoidFillerBlock: "", recessiveVoidFillerBlock: "",
};
const emptyEncoded = await roundTrip(empty);
const bytes = (await decodeUrlParamBytes(emptyEncoded.replace(/Z([012])/g, (_, digit) => "Z-_"[Number(digit)])))!;
// Pin field/enum order, not mutable catalog positions or compressor-specific output.
assert.equal(Buffer.from(bytes).toString("hex"),
  "05ffffffcf03a726" + "00".repeat(64) + "50000214000000000000070000020501000204000000");
// A built-in preset is named, not spelled out, and a link holds only the settings it was given.
const partial: FullPreset = { blockPreset: standard.blockPreset, customColors: [], selectedBlocksCustom: {}, minecraftVersion: "26.2",
  buildMode: BuildMode.StaircaseGroup, supportMode: SupportMode.None, buildAtWorldMinY: true, belowPlatformWater: false };
const partialBytes = Buffer.from("05808c8028a72609" + Buffer.from("Fullblock").toString("hex") + "00010700", "hex");
assert.equal(await roundTrip(partial), raw(partialBytes));
assert.equal(await decodeFullPreset(raw(Buffer.from(partialBytes.toString("hex").replace("46756c6c", "47756c6c"), "hex"))), null, "An unknown built-in name");
await roundTrip({ ...partial, blockPreset: custom.blockPreset, customColors: custom.customColors, selectedBlocksCustom: custom.selectedBlocksCustom });
const compression = Object.getOwnPropertyDescriptor(globalThis, "CompressionStream");
try {
  Object.defineProperty(globalThis, "CompressionStream", { configurable: true, value: undefined });
  const fallback = await roundTrip(empty);
  assert.match(fallback, /^[rp]/);
} finally {
  if (compression) Object.defineProperty(globalThis, "CompressionStream", compression);
  else Reflect.deleteProperty(globalThis, "CompressionStream");
}

// Format 1 counted blocks in its own catalog order, visible and hidden.
const format1Blocks = { 7: "oak_leaves", 11: "bedrock", 28: "sniffer_egg" };
const format1Tokens = BASE_COLORS.map((_, id) => ({ 7: "02", 11: "0d", 28: "28" })[id] ?? "00").join("");
assert.deepEqual(await decodeFullPreset(raw(Buffer.from("01a72600" + format1Tokens + "00" + "06000000000000000007000201050002040000", "hex"))),
  { ...empty, blockPreset: { name: "", selectedBlocks: { ...empty.blockPreset.selectedBlocks, ...format1Blocks } } });
// Format 2 and 3 fixtures from the published encoders; literal blocks keep them independent of catalog order.
assert.deepEqual(await decodeFullPreset(raw(Buffer.from("02a726" + "00".repeat(64) + "06000000000000000007000201050002040000", "hex"))), empty);
// Their flag 0x80 marked an explicit growth cover after the fallback section.
assert.deepEqual(await decodeFullPreset(raw(Buffer.from("03a726" + "00".repeat(64) + "860000000000000000070002010500020400000000", "hex"))), { ...empty, growthCover: "" });
const publishedFallbackBytes = Buffer.from("03a7260001096578616d706c653a61" + "00".repeat(62)
  + "0600000000000000000700020105000204000001000101096578616d706c653a62", "hex");
const publishedFallback = { ...empty, blockPreset: { name: "", selectedBlocks: { ...empty.blockPreset.selectedBlocks, 0: "example:a" },
  blockFallbacks: { 0: ["example:b"] } } };
assert.deepEqual(await decodeFullPreset(raw(publishedFallbackBytes)), publishedFallback);
await roundTrip({ ...empty, partyMinHeight: true });
await roundTrip({ ...withFallbacks, partyMinHeight: true });
// Format 4 wrote every setting; its retired Combine tiles flag (256) is read and dropped.
for (const [flags, partyMinHeight] of [["06", false], ["8602", false], ["8603", true]] as const) {
  assert.deepEqual(await decodeFullPreset(raw(Buffer.from("04a726" + "00".repeat(64) + flags + "000214000000000000000700020105000204000000", "hex"))),
    { ...empty, partyMinHeight });
}

// TEMP: published text URLs remain readable, but never restore their retired
// import-policy setting or supply values for settings the old format omitted.
const legacySections = [
  "Published preset", BASE_COLORS.map(() => "-").join(","),
  "cobblestone", "resin_block", "none", "suppress_2layer",
  "1,2,3:example%3Aruby:example%3Aruby,glass", "1", "slime_block", "0",
  "slime_block", "honey_block", "1", "0", "0", "east_to_west", "moss_block", "resin_block", "g3",
];
legacySections[1] = legacySections[1].replace("-", "0");
const legacyRaw = (text: string) => `r${Buffer.from(text).toString("base64url")}`;
const legacy = await decodeFullPreset(legacyRaw(legacySections.join("|")));
assert.deepEqual(legacy, {
  blockPreset: { name: "Published preset", selectedBlocks: { ...empty.blockPreset.selectedBlocks, 0: BASE_COLORS[0].blocks[0] } },
  customColors: [{ r: 1, g: 2, b: 3, blocks: ["example:ruby", "glass"] }], selectedBlocksCustom: { 0: "example:ruby" },
  supportFiller: "cobblestone", shadeFiller: "resin_block", supportMode: SupportMode.None, buildMode: BuildMode.Suppress2Layer,
  suppress2LayerLateFillerBlock: "slime_block", proPaletteSeed: false, dominateVoidFillerBlock: "slime_block",
  recessiveVoidFillerBlock: "honey_block", mixSteps: true, buildAtWorldMinY: false, crubTech: false,
  suppressStepDirection: SuppressStepDirection.EastToWest, crubTechShadeBreakableFillerBlock: "moss_block",
  crubTechShadePushableFillerBlock: "resin_block", suppress2LayerLatePairsGap: 3,
});
await roundTrip({ ...standard, ...legacy! });
const published = await decodeFullPreset("zVY3BCsJADER_xZuXEbLbtfUsePcPSluCFtvd0qxKIR8v21apDCSTzAu5vPayO4e4u44sHPUAA-NAqcEgw-wz5HDIU2IdCriNCpzgEmIIlhKSDgmEAoQcx9kvsj-XiIVK_LfO0ibUdccSg2cdWVpf1l1oHurTQp7DMLJIabtq4lHVqHRtzytDf9M9eJ5Wb5SUlCuJZQzlmyVqH0TWdPvnZj4");
assert.equal(published?.blockPreset.name, "Ev's Bot Preset");
assert.equal(published?.blockPreset.selectedBlocks[12], "jungle_leaves[waterlogged=true]");
assert.equal(published?.buildMode, BuildMode.Suppress2Layer);
assert.equal(published?.buildAtWorldMinY, false);
assert.equal(published?.minecraftVersion, undefined);
assert.equal(published && "autoFixInvalidColors" in published, false);
await roundTrip({ ...standard, ...published! });
for (const [id, index, block] of [
  [11, 8, "smooth_stone_slab"], [11, 17, "gravel"],
  [18, 11, "bamboo_mosaic"], [15, 30, "waxed_copper_grate"],
] as const) {
  const selections = BASE_COLORS.map(() => "-"); selections[id] = String(index);
  const decoded = await decodeFullPreset(legacyRaw(`Published ordering|${selections.join(",")}`));
  assert.equal(decoded?.blockPreset.selectedBlocks[id], block);
}
assert.equal(await decodeFullPreset("zHcYhDoNAEAXQ2f93Z03cggWBoJa73IAHNBSoq0CRAeo5KPJLLcKQGnnquZ2Z1xn2X1fS9NOazPM4zKuwoohRJ8AFAlmZ1jSrNYPm8Z0EzAZ0nB46KeBO9CeYWi740Z2bDx48HQSBXRB4EXZ1"), null);
for (const [section, value] of [[1, "999"], [4, "invalid"], [5, "invalid"], [6, "256,2,3::glass"], [6, "1,2,3:%xx:glass"], [12, "invalid"], [15, "invalid"], [18, "g-1"]] as const) {
  const invalid = legacySections.slice(); invalid[section] = value;
  assert.equal(await decodeFullPreset(legacyRaw(invalid.join("|"))), null);
}

for (let length = 0; length < bytes.length; ++length) {
  assert.equal(await decodeFullPreset(raw(bytes.subarray(0, length))), null, `truncated at ${length}`);
}
// Format, a five-byte mask, the data version, then the name, blocks and custom colors; the booleans precede the values.
const booleansOffset = 9 + BASE_COLORS.length + 1;
for (const [offset, value] of [[0, 1], [0, 255], [5, 4], [6, 0], [7, 127], [8, 1], [9, 255], [booleansOffset + 10, 255], [booleansOffset + 11, 255]]) {
  const corrupt = bytes.slice(); corrupt[offset] = value;
  assert.equal(await decodeFullPreset(raw(corrupt)), null, `corrupt offset ${offset}`);
}
assert.equal(await decodeFullPreset(raw(Uint8Array.from([...bytes, 0]))), null);
// The booleans share an integer; a bit beyond the ones the link carries is rejected.
assert.equal(await decodeFullPreset(raw(Uint8Array.from([...bytes.subarray(0, booleansOffset), 0x80, 0x02, ...bytes.subarray(booleansOffset + 1)]))), null);
const fallbackBytes = (await decodeUrlParamBytes(fallbackUrl.replace(/Z([012])/g, (_, digit) => "Z-_"[Number(digit)])))!;
for (let length = 0; length < fallbackBytes.length; ++length) {
  assert.equal(await decodeFullPreset(raw(fallbackBytes.subarray(0, length))), null, `truncated fallback at ${length}`);
}
// The fallback section ends the payload and must be valid and sparse.
for (const section of [[], [63], [1], [1, 62, 1, 2], [1, 18, 0], [1, 18, 1, 0]]) {
  assert.equal(await decodeFullPreset(raw(Uint8Array.from([...bytes.subarray(0, -1), ...section]))), null);
}
// Invalid lengths, UTF-8, overlong and overflowing varints.
for (const nameBytes of [[255, 255, 255, 255, 127], [128, 0], [1, 255], Array(9).fill(255)]) {
  assert.equal(await decodeFullPreset(raw(Uint8Array.from([...bytes.subarray(0, 8), ...nameBytes, ...bytes.subarray(9)]))), null);
}
for (const malformed of ["", "r%%%", "zAAAA", "xAA", `${emptyEncoded}Z`, `${emptyEncoded}Z3`, `${emptyEncoded}Za`, `${emptyEncoded}-`, `${emptyEncoded}_`, raw(new TextEncoder().encode("Old preset|0,1,2|{}"))]) {
  assert.equal(await decodeFullPreset(malformed), null);
}
for (const invalid of [
  { layerGap: -1 }, { flatWaterDrop: 0.5 }, { darkWaterDrop: Infinity }, { westEastSlopeRise: Number.MAX_SAFE_INTEGER },
  { buildMode: "unknown" }, { minecraftVersion: "unknown" },
  { blockPreset: { ...standard.blockPreset, name: "\ud800" } },
  { customColors: [{ r: 256, g: 0, b: 0, blocks: [] }] },
]) {
  await assert.rejects(encodeFullPreset({ ...standard, ...invalid } as FullPreset));
}

// Local saved presets still use JSON and keep their existing custom colors/states.
const saved = { ...custom.blockPreset, customColors: custom.customColors, selectedBlocksCustom: custom.selectedBlocksCustom };
const storage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
let storedPresets: unknown = [saved];
try {
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    getItem: (key: string) => key === STORAGE_KEYS.presets ? JSON.stringify(storedPresets) : null,
  } });
  assert.deepEqual(loadPresets().at(-1), saved);
  const savedFallbacks = { ...saved, selectedBlocks: withFallbacks.blockPreset.selectedBlocks, blockFallbacks: withFallbacks.blockPreset.blockFallbacks };
  storedPresets = [savedFallbacks];
  assert.deepEqual(loadPresets().at(-1), savedFallbacks);
  storedPresets = [null, { name: 42 }, { name: "Broken", selectedBlocks: [] }, saved];
  assert.deepEqual(loadPresets().slice(BUILTIN_PRESET_NAMES.length), [saved], "A malformed record must not discard other saved presets");
  BASE_COLORS.forEach(color => { color.blocks = [...color.blocks].reverse(); });
  EXCLUDED_BLOCKS.forEach((row, id) => { EXCLUDED_BLOCKS[id] = [...row].reverse(); });
  assert.deepEqual(loadPresets().at(-1), saved, "Local presets store names, not catalog positions");
} finally {
  BASE_COLORS.forEach((color, id) => { color.blocks = originalRows[id]; EXCLUDED_BLOCKS[id] = originalExcluded[id]; });
  if (storage) Object.defineProperty(globalThis, "localStorage", storage);
  else Reflect.deleteProperty(globalThis, "localStorage");
}
assert.deepEqual([...seenEscapes].sort(), ["Z0", "Z1", "Z2"]);
console.log(`${roundTrips} preset round-trips, malformed payload rejection, and local JSON storage checks passed.`);
