/**
 * Public API:
 * - encodeFullPreset()
 * - decodeFullPreset()
 * - loadPresets()
 * - SharedSettings
 * - TEXT_DECODER
 * - PresetReader
 * - block
 * - PresetHead
 * - readBlockFallbacks()
 * - ImportedPreset
 * - readSetting()
 *
 * Callers:
 * - src/Index.tsx
 * - src/lib/codecPresetLegacy.ts
 */
import { MINECRAFT_VERSIONS, type MinecraftVersion } from "@/data/minecraftVersions";
import { STORAGE_KEYS } from "@/data/storageKeys";
import { arePresetBlocksEqual, BUILTIN_PRESET_NAMES, getBuiltinPreset, type BlockPreset } from "@/data/presets";
import type { ColorRgb } from "@/types/color";
import { BuildMode, SuppressStepDirection } from "@/types/conversion";
import { SupportMode } from "@/types/ui";
import { decodeUrlParamBytes, encodeUrlParamBytes } from "@/lib/codecUrlParam";
import { getSelectedCustomColorBlock } from "@/utils/customColors";
import { sanitizeUserBlockEntry } from "@/lib/blockId";
import { getMinecraftCatalog } from "@/lib/minecraftVersion";
import { areBlockFallbacksEqual, normalizeBlockFallbacks } from "@/lib/presetFallbacks";

// The settings a share link can carry, in the order of STORAGE_KEYS; the link format follows it.
export interface SharedSettings {
  supportFiller: string;
  growthCover: string;
  shadeFiller: string;
  crubTechShadeBreakableFillerBlock: string;
  crubTechShadePushableFillerBlock: string;
  suppress2LayerLateFillerBlock: string;
  dominateVoidFillerBlock: string;
  recessiveVoidFillerBlock: string;
  buildMode: BuildMode;
  supportMode: SupportMode;
  suppressStepDirection: SuppressStepDirection;
  suppressCenterOut: boolean;
  vsFillerLoadSpotDirection: SuppressStepDirection;
  partyMinHeight: boolean;
  proPaletteSeed: boolean;
  layerGap: number;
  suppress2LayerLatePairsGap: number;
  crubTech: boolean;
  mixSteps: boolean;
  keepSuppressExtras: boolean;
  lightWaterDrop: number;
  flatWaterDrop: number;
  darkWaterDrop: number;
  buildAtWorldMinY: boolean;
  applySupportFloorYs: boolean;
  belowPlatformWater: boolean;
  westEastSlopeEnabled: boolean;
  westEastSlopeRun: number;
  westEastSlopeRise: number;
  // Every link carries the version: block availability depends on it.
  minecraftVersion: MinecraftVersion;
}

// A link carries the settings its sender chose to share; the rest keep the reader's own values.
interface FullPreset extends Partial<SharedSettings> {
  minecraftVersion: MinecraftVersion;
  blockPreset: BlockPreset;
  customColors: ColorRgb[];
  selectedBlocksCustom: Record<number, string>;
}

// codecPresetLegacy.ts reads the older formats.
const FORMAT_VERSION = 5;
// Alphanumeric transport: Z0 = Z, Z1 = -, Z2 = _. Escape Z itself to avoid ambiguity.
const TRANSPORT_ESCAPES = "Z-_";
const TEXT_ENCODER = new TextEncoder();
export const TEXT_DECODER = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

// Alphabetical indices ignore display order; use code-unit sorting, never localeCompare.
// Filter by the URL's exact DataVersion, not today's dropdown range endpoint, so
// future-version additions cannot shift older indices. Renames, removals, same-version
// additions and moves between color/visibility lists can still break affected links.
function getPresetCatalog(dataVersion: number) {
  const catalog = getMinecraftCatalog(dataVersion);
  return { blocks: catalog.blocks.map(row => row.toSorted()), excluded: catalog.excluded.map(row => row.toSorted()) };
}
type PresetCatalog = ReturnType<typeof getPresetCatalog>;

class PresetWriter {
  readonly bytes: number[] = [];

  byte(value: number): void {
    if (!Number.isInteger(value) || value < 0 || value > 255) throw new Error("Invalid preset byte");
    this.bytes.push(value);
  }

  uint(value: number): void {
    if (!Number.isSafeInteger(value) || value < 0) throw new Error("Invalid preset integer");
    while (value >= 128) {
      this.byte((value % 128) | 128);
      value = Math.floor(value / 128);
    }
    this.byte(value);
  }

  text(value: string): void {
    if (typeof value !== "string" || !value.isWellFormed()) throw new Error("Invalid preset string");
    const bytes = TEXT_ENCODER.encode(value);
    this.uint(bytes.length);
    for (const byte of bytes) this.byte(byte);
  }

  block(value: string, catalog: readonly string[], excluded: readonly string[] = []): void {
    if (typeof value !== "string") throw new Error("Invalid preset block");
    const normalIndex = catalog.indexOf(value);
    const index = normalIndex >= 0 ? normalIndex : excluded.indexOf(value);
    // 0: unassigned, 1: literal; 2+: index with a low bit for the hidden list.
    this.uint(value === "" ? 0 : index < 0 ? 1 : 2 + index * 2 + Number(normalIndex < 0));
    if (value !== "" && index < 0) this.text(value);
  }
}

export class PresetReader {
  private offset = 0;
  constructor(private readonly bytes: Uint8Array) {}
  get remaining(): number { return this.bytes.length - this.offset; }

  byte(): number {
    if (!this.remaining) throw new Error("Truncated preset");
    return this.bytes[this.offset++];
  }

  uint(): number {
    let value = 0;
    for (let shift = 0; shift <= 49; shift += 7) {
      const byte = this.byte();
      value += (byte & 127) * 2 ** shift;
      if (!Number.isSafeInteger(value)) break;
      if (byte < 128) {
        if (shift > 0 && byte === 0) break;
        return value;
      }
    }
    throw new Error("Invalid preset integer");
  }

  count(): number {
    const value = this.uint();
    // Every counted item consumes at least one byte. Bound loops before allocating.
    if (value > this.remaining) throw new Error("Invalid preset count");
    return value;
  }

  text(): string {
    const length = this.count();
    const value = TEXT_DECODER.decode(this.bytes.subarray(this.offset, this.offset + length));
    this.offset += length;
    return value;
  }

  block(catalog: readonly string[], excluded: readonly string[] = []): string {
    const token = this.uint();
    if (token === 0) return "";
    if (token === 1) return this.text();
    const block = (token % 2 ? excluded : catalog)[Math.floor((token - 2) / 2)];
    if (block === undefined) throw new Error("Invalid preset block reference");
    return block;
  }
}

type ValueCodec<T> = {
  write: (writer: PresetWriter, value: T, catalog: PresetCatalog) => void;
  read: (reader: PresetReader, catalog: PresetCatalog) => T;
};
const integer: ValueCodec<number> = { write: (writer, value) => writer.uint(value), read: reader => reader.uint() };
const signedInteger: ValueCodec<number> = {
  write: (writer, value) => {
    if (!Number.isSafeInteger(value)) throw new Error("Invalid signed preset integer");
    writer.uint(value < 0 ? -value * 2 - 1 : value * 2);
  },
  read: reader => { const value = reader.uint(); return value % 2 ? -(value + 1) / 2 : value / 2; },
};
export const block: ValueCodec<string> = {
  write: (writer, value, catalog) => {
    const id = catalog.blocks.findIndex((row, id) => row.includes(value) || catalog.excluded[id].includes(value));
    writer.uint(value === "" ? 0 : id < 0 ? 1 : id + 2);
    if (value === "") return;
    if (id < 0) writer.text(value);
    else writer.block(value, catalog.blocks[id], catalog.excluded[id]);
  },
  read: (reader, catalog) => {
    const token = reader.uint();
    if (token === 0) return "";
    if (token === 1) return reader.text();
    const id = token - 2;
    if (!catalog.blocks[id]) throw new Error("Invalid preset color reference");
    return reader.block(catalog.blocks[id], catalog.excluded[id]);
  },
};
function enumCodec<T extends string>(values: readonly T[]): ValueCodec<T> {
  return {
    write: (writer, value) => writer.uint(values.indexOf(value)),
    read: reader => {
      const value = values[reader.uint()];
      if (value === undefined) throw new Error("Invalid preset enum");
      return value;
    },
  };
}

const direction = enumCodec([
  SuppressStepDirection.EastToWest, SuppressStepDirection.WestToEast,
  SuppressStepDirection.NorthToSouth, SuppressStepDirection.SouthToNorth,
]);
type SettingKey = Exclude<keyof SharedSettings, "minecraftVersion">;
type BooleanKey = { [K in SettingKey]: SharedSettings[K] extends boolean ? K : never }[SettingKey];
type ValueKey = Exclude<SettingKey, BooleanKey>;

// Wire schema of format 5, in the order of SharedSettings. A link opens with a mask of what it carries:
// bit 0 for the preset's blocks, then one bit per entry here. The booleans it carries share one integer (null below).
// New settings go at the end, where links written before them simply lack the bit.
// A setting that stops being shared keeps its entry and is no longer sent.
// Moving or removing an entry, or changing how a value is written (enum order included), needs a new FORMAT_VERSION.
const SETTINGS: { [K in SettingKey]: SharedSettings[K] extends boolean ? null : ValueCodec<SharedSettings[K]> } = {
  supportFiller: block,
  growthCover: block,
  shadeFiller: block,
  crubTechShadeBreakableFillerBlock: block,
  crubTechShadePushableFillerBlock: block,
  suppress2LayerLateFillerBlock: block,
  dominateVoidFillerBlock: block,
  recessiveVoidFillerBlock: block,
  buildMode: enumCodec([
    BuildMode.Flat, BuildMode.InclineUp, BuildMode.InclineDown,
    BuildMode.StaircaseNorthline, BuildMode.StaircaseSouthline, BuildMode.StaircaseClassic,
    BuildMode.StaircaseValley, BuildMode.StaircaseGroup, BuildMode.StaircaseParty,
    BuildMode.SuppressSplitRow, BuildMode.SuppressSplitChecker,
    BuildMode.SuppressStepPairs, BuildMode.SuppressStepChecker, BuildMode.Suppress2Layer,
    BuildMode.Suppress2LayerLateFillers, BuildMode.Suppress2LayerLatePairs,
  ]),
  supportMode: enumCodec([SupportMode.None, SupportMode.All, SupportMode.Steps, SupportMode.Fragile, SupportMode.Water]),
  suppressStepDirection: direction,
  suppressCenterOut: null,
  vsFillerLoadSpotDirection: direction,
  partyMinHeight: null,
  proPaletteSeed: null,
  layerGap: integer,
  suppress2LayerLatePairsGap: integer,
  crubTech: null,
  mixSteps: null,
  keepSuppressExtras: null,
  lightWaterDrop: integer,
  flatWaterDrop: integer,
  darkWaterDrop: integer,
  buildAtWorldMinY: null,
  applySupportFloorYs: null,
  belowPlatformWater: null,
  westEastSlopeEnabled: null,
  westEastSlopeRun: integer,
  westEastSlopeRise: signedInteger,
};
const SETTING_KEYS = Object.keys(SETTINGS) as SettingKey[];
const isBooleanKey = (key: SettingKey): key is BooleanKey => SETTINGS[key] === null;
const hasBit = (bits: number, bit: number) => Math.floor(bits / 2 ** bit) % 2 === 1;

function writeSetting<K extends ValueKey>(writer: PresetWriter, preset: Partial<SharedSettings>, key: K, catalog: PresetCatalog): void {
  (SETTINGS[key] as ValueCodec<SharedSettings[K]>).write(writer, preset[key]!, catalog);
}
// Callers:
// - src/lib/codecPresetLegacy.ts
export function readSetting<K extends ValueKey>(reader: PresetReader, preset: Partial<SharedSettings>, key: K, catalog: PresetCatalog): void {
  preset[key] = (SETTINGS[key] as ValueCodec<SharedSettings[K]>).read(reader, catalog);
}

// Callers:
// - src/Index.tsx
export async function encodeFullPreset(preset: FullPreset): Promise<string> {
  const dataVersion = MINECRAFT_VERSIONS[preset.minecraftVersion]?.dataVersion;
  if (dataVersion === undefined) throw new Error("Invalid preset Minecraft version");
  const catalog = getPresetCatalog(dataVersion);
  const { name, selectedBlocks, blockFallbacks } = preset.blockPreset;
  // A built-in preset is named and not spelled out, so it opens as that built-in even after its blocks change.
  // If one is ever renamed or removed, its old name has to stay readable here.
  const builtin = getBuiltinPreset(name);
  const spelled = !builtin || !arePresetBlocksEqual(builtin.selectedBlocks, selectedBlocks) || !areBlockFallbacksEqual(builtin.blockFallbacks, blockFallbacks);
  const fallbacks = spelled ? Object.entries(normalizeBlockFallbacks(blockFallbacks, selectedBlocks) ?? {}) : [];
  const keys = SETTING_KEYS.filter(key => preset[key] !== undefined);
  const booleans = keys.filter(isBooleanKey);
  const writer = new PresetWriter();
  writer.byte(FORMAT_VERSION);
  writer.uint(keys.reduce((mask, key) => mask + 2 ** (SETTING_KEYS.indexOf(key) + 1), Number(spelled)));
  writer.uint(dataVersion);
  writer.text(name);
  if (spelled) catalog.blocks.forEach((row, id) => writer.block(selectedBlocks[id] ?? "", row, catalog.excluded[id]));
  writer.uint(preset.customColors.length);
  preset.customColors.forEach((color, id) => {
    writer.byte(color.r);
    writer.byte(color.g);
    writer.byte(color.b);
    writer.uint(color.blocks.length);
    for (const value of color.blocks) writer.text(value);
    writer.block(getSelectedCustomColorBlock(preset.selectedBlocksCustom, id, preset.customColors), color.blocks);
  });
  if (booleans.length) writer.uint(booleans.reduce((bits, key, bit) => bits + Number(preset[key]) * 2 ** bit, 0));
  for (const key of keys) if (!isBooleanKey(key)) writeSetting(writer, preset, key, catalog);
  if (spelled) writer.uint(fallbacks.length);
  for (const [key, blocks] of fallbacks) {
    const id = Number(key);
    writer.uint(id);
    writer.uint(blocks.length);
    for (const block of blocks) writer.block(block, catalog.blocks[id], catalog.excluded[id]);
  }
  const encoded = await encodeUrlParamBytes(Uint8Array.from(writer.bytes));
  return encoded.replace(/[Z_-]/g, char => `Z${TRANSPORT_ESCAPES.indexOf(char)}`);
}

// Reads what every binary format shares, from the Minecraft version through the custom colors.
function readPresetHead(reader: PresetReader, getCatalog = getPresetCatalog, spelled = true) {
  const dataVersion = reader.uint();
  const versions = Object.keys(MINECRAFT_VERSIONS) as MinecraftVersion[];
  if (dataVersion < MINECRAFT_VERSIONS[versions[0]].dataVersion) return null;
  const minecraftVersion = versions.find(version => MINECRAFT_VERSIONS[version].dataVersion >= dataVersion);
  if (!minecraftVersion) return null;
  const catalog = getCatalog(dataVersion);
  const name = reader.text();
  const builtin = spelled ? undefined : getBuiltinPreset(name);
  if (!spelled && !builtin) return null;
  const selectedBlocks = Object.fromEntries(catalog.blocks.map((row, id) => [id, builtin ? builtin.selectedBlocks[id] ?? "" : reader.block(row, catalog.excluded[id])]));
  const customColors: ColorRgb[] = [];
  const selectedBlocksCustom: Record<number, string> = {};
  const count = reader.count();
  for (let id = 0; id < count; ++id) {
    const r = reader.byte(), g = reader.byte(), b = reader.byte();
    const blockCount = reader.count();
    const blocks = Array.from({ length: blockCount }, () => reader.text());
    const selected = reader.block(blocks);
    if (selected !== "" && !blocks.includes(selected)) return null;
    customColors.push({ r, g, b, blocks });
    selectedBlocksCustom[id] = selected;
  }
  return { minecraftVersion, catalog, name, selectedBlocks, customColors, selectedBlocksCustom, builtin };
}
export type PresetHead = NonNullable<ReturnType<typeof readPresetHead>>;

// Callers:
// - src/lib/codecPresetLegacy.ts
export function readBlockFallbacks(reader: PresetReader, { catalog, selectedBlocks }: PresetHead): Record<number, string[]> | null {
  const blockFallbacks: Record<number, string[]> = {};
  const count = reader.count();
  if (count > catalog.blocks.length) return null;
  for (let i = 0; i < count; ++i) {
    const id = reader.uint();
    if (!catalog.blocks[id] || !selectedBlocks[id] || blockFallbacks[id]) return null;
    const choices = Array.from({ length: reader.count() }, () => reader.block(catalog.blocks[id], catalog.excluded[id]));
    if (!choices.length || choices.some(block => !block || block === selectedBlocks[id]) || new Set(choices).size !== choices.length) return null;
    blockFallbacks[id] = choices;
  }
  return blockFallbacks;
}

function readPresetTail(reader: PresetReader, head: PresetHead, mask: number) {
  if (mask >= 2 ** SETTING_KEYS.length) return null;
  const keys = SETTING_KEYS.filter((_, bit) => hasBit(mask, bit));
  const booleans = keys.filter(isBooleanKey);
  const bits = booleans.length ? reader.uint() : 0;
  if (bits >= 2 ** booleans.length) return null;
  const settings: Partial<SharedSettings> = {};
  booleans.forEach((key, bit) => settings[key] = hasBit(bits, bit));
  for (const key of keys) if (!isBooleanKey(key)) readSetting(reader, settings, key, head.catalog);
  const blockFallbacks = head.builtin ? head.builtin.blockFallbacks ?? {} : readBlockFallbacks(reader, head);
  return blockFallbacks && { settings, blockFallbacks };
}

async function decodeBinaryPreset(encoded: string): Promise<ImportedPreset | null> {
  try {
    if (!/^[A-Za-z0-9]+$/.test(encoded)) return null;
    const unescaped = encoded.replace(/Z(.)?/g, (_, digit: string) => {
      const index = "012".indexOf(digit);
      if (index < 0) throw new Error("Invalid preset escape");
      return TRANSPORT_ESCAPES[index];
    });
    const bytes = await decodeUrlParamBytes(unescaped);
    if (!bytes) return null;
    const reader = new PresetReader(bytes);
    const format = reader.byte();
    // Older links are rare, so their reader loads only for them.
    const legacy = format === FORMAT_VERSION ? null : await import("@/lib/codecPresetLegacy");
    const mask = legacy ? 1 : reader.uint();
    const head = readPresetHead(reader, await legacy?.getLegacyCatalog(format), hasBit(mask, 0));
    if (!head) return null;
    const tail = legacy ? legacy.readLegacyPresetTail(reader, head, format) : readPresetTail(reader, head, Math.floor(mask / 2));
    if (!tail || reader.remaining !== 0) return null;
    const { minecraftVersion, name, selectedBlocks, customColors, selectedBlocksCustom } = head;
    const { settings, blockFallbacks } = tail;
    return { blockPreset: { name, selectedBlocks, ...(Object.keys(blockFallbacks).length ? { blockFallbacks } : {}) }, customColors, selectedBlocksCustom, ...settings, minecraftVersion };
  } catch {
    return null;
  }
}

export type ImportedPreset = Pick<FullPreset, "blockPreset" | "customColors" | "selectedBlocksCustom"> & Partial<SharedSettings>;

// Callers:
// - src/Index.tsx
export async function decodeFullPreset(encoded: string): Promise<ImportedPreset | null> {
  return await decodeBinaryPreset(encoded) ?? await (await import("@/lib/codecPresetLegacy")).decodeTextPreset(encoded);
}

// Callers:
// - src/Index.tsx
export function loadPresets(): BlockPreset[] {
  const builtins = BUILTIN_PRESET_NAMES.flatMap(name => {
    const builtin = getBuiltinPreset(name);
    return builtin ? [builtin] : [];
  });
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.presets);
    if (!raw) return builtins;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return builtins;
    return [
      ...builtins,
      ...parsed
        .filter((preset): preset is BlockPreset =>
          preset !== null && typeof preset === "object" && typeof preset.name === "string"
          && !getBuiltinPreset(preset.name)
          && (preset.selectedBlocks === undefined || (preset.selectedBlocks !== null
            && typeof preset.selectedBlocks === "object" && !Array.isArray(preset.selectedBlocks)
            && Object.values(preset.selectedBlocks).every(block => typeof block === "string"))),
        )
        .map(({ name, selectedBlocks: stored, blockFallbacks, customColors, selectedBlocksCustom }) => {
          // Saved entries may predate default states (e.g. a bare glow_lichen).
          const selectedBlocks = Object.fromEntries(Object.entries(stored ?? {}).map(([id, block]) => [id, sanitizeUserBlockEntry(block)]));
          const fallbacks = normalizeBlockFallbacks(blockFallbacks, selectedBlocks);
          return {
            name,
            selectedBlocks,
            ...(fallbacks ? { blockFallbacks: fallbacks } : {}),
            customColors,
            selectedBlocksCustom,
          };
        }),
    ];
  } catch {
    /* ignore */
  }
  return builtins;
}
