/**
 * Notes:
 * - Selects the active locale catalog and applies interpolation/plural formatting at runtime.
 * - Locale catalogs live under `src/data/i18n/` and are intended to remain pure data only.
 *
 * Public API:
 * - PaletteNoticeKind
 * - PaletteNotice
 * - LOCALE_BROWSER
 * - LocalePreference
 * - SUPPORTED_LOCALES
 * - getLocalePreference()
 * - setLocalePreference()
 * - getLocaleLabel()
 * - messages
 *
 * Callers:
 * - src/Index.tsx
 * - src/components/ImageColorNotice.tsx
 * - src/components/PackedBlockIcon.tsx
 * - src/components/PanelColorBlockTable.tsx
 * - src/components/PanelCredits.tsx
 * - src/components/PanelCustomColors.tsx
 * - src/components/PanelImagePreview.tsx
 * - src/components/PresetFallbackDialog.tsx
 * - src/components/PreviewMapHash.tsx
 * - src/components/SecretsSettingsDialog.tsx
 * - src/components/ToolbarBuildSettings.tsx
 * - src/components/ToolbarFillerSettings.tsx
 * - src/components/ToolbarPresetSettings.tsx
 * - src/lib/colorGridParsing.ts
 * - src/lib/colorGridParsingCore.ts
 * - src/lib/tileParsing.worker.ts
 * - src/lib/tileParsingWorkerClient.ts
 * - src/lib/tileParsingWorkerTypes.ts
 */
import { STORAGE_KEYS } from "@/data/storageKeys";
import { normalizeBlockId } from "./blockId";
import type { InvalidColorsPalette } from "@/data/defaultSettings";
import { enCatalog, type MessageCatalog } from "@/data/i18n/en";
import { esCatalog } from "@/data/i18n/es";
import { Shade } from "@/types/color";
import { BuildMode, SuppressStepDirection } from "@/types/conversion";
import { SupportMode, type BlockDisplayMode, type ColumnId } from "@/types/ui";
import { buildModeUsesLayerGap } from "@/utils/conversion";

type TemplateValues = Record<string, string | number>;

type PluralForms = {
  zero?: string;
  one?: string;
  two?: string;
  few?: string;
  many?: string;
  other: string;
};

const CATALOGS = {
  en: enCatalog,
  es: esCatalog,
} as const satisfies Record<string, MessageCatalog>;
const LOCALE_LABELS = {
  en: "English",
  es: "Español",
} as const satisfies Record<keyof typeof CATALOGS, string>;

type SupportedLocale = keyof typeof CATALOGS;
type ActiveCatalog = MessageCatalog;

const FALLBACK_LOCALE: SupportedLocale = "en";
export const LOCALE_BROWSER = "browser";
export type LocalePreference = SupportedLocale | typeof LOCALE_BROWSER;
export const SUPPORTED_LOCALES = Object.keys(CATALOGS) as SupportedLocale[];

function resolveLocale(rawLocale?: string): SupportedLocale {
  const localeBase = rawLocale?.trim().toLowerCase().split(/[-_]/)[0];
  return localeBase && localeBase in CATALOGS ? (localeBase as SupportedLocale) : FALLBACK_LOCALE;
}

function resolveLocaleOverride(rawLocale: string | null | undefined): SupportedLocale | null {
  const locale = rawLocale?.trim().toLowerCase();
  return locale && locale in CATALOGS ? (locale as SupportedLocale) : null;
}

function getStoredLocale(): SupportedLocale | null {
  try {
    return resolveLocaleOverride(localStorage.getItem(STORAGE_KEYS.language));
  } catch {
    return null;
  }
}

function getActiveCatalog(): ActiveCatalog {
  const storedLocale = getStoredLocale();
  if (storedLocale) return CATALOGS[storedLocale];
  const browserLocale = typeof navigator !== "undefined" ? navigator.language : undefined;
  return CATALOGS[resolveLocale(browserLocale)];
}

const catalog = getActiveCatalog();
const pluralRules = new Intl.PluralRules(catalog.locale);

function getStepDirectionLabel(direction: SuppressStepDirection, centerOut: boolean): string {
  if (!centerOut) return catalog.buildMode.stepDirectionLabels[direction];
  return direction === SuppressStepDirection.EastToWest || direction === SuppressStepDirection.WestToEast
    ? catalog.buildMode.centerOutEastWest : catalog.buildMode.centerOutNorthSouth;
}

// Callers:
// - src/Index.tsx
export function getLocalePreference(): LocalePreference {
  return getStoredLocale() ?? LOCALE_BROWSER;
}

// Callers:
// - src/Index.tsx
export function setLocalePreference(locale: LocalePreference): boolean {
  try {
    if (locale === LOCALE_BROWSER) localStorage.removeItem(STORAGE_KEYS.language);
    else localStorage.setItem(STORAGE_KEYS.language, locale);
    return true;
  } catch {
    return false;
  }
}

// Callers:
// - src/Index.tsx
export function getLocaleLabel(locale: SupportedLocale): string {
  return LOCALE_LABELS[locale];
}

// The text around {name}, for templates whose name is rendered as a link.
function splitAtName(template: string): [string, string] {
  const [before = "", after = ""] = template.split("{name}");
  return [before, after];
}

function formatTemplate(template: string, values: TemplateValues): string {
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (_, key: string) => String(values[key] ?? `{${key}}`));
}

function selectPluralTemplate(forms: string | PluralForms, count: number): string {
  if (typeof forms === "string") return forms;
  const pluralCategory = pluralRules.select(count);
  return (pluralCategory === "zero" && forms.zero) ||
    (pluralCategory === "one" && forms.one) ||
    (pluralCategory === "two" && forms.two) ||
    (pluralCategory === "few" && forms.few) ||
    (pluralCategory === "many" && forms.many) ||
    forms.other;
}

function formatPlural(forms: PluralForms, count: number, values: TemplateValues = {}): string {
  return formatTemplate(selectPluralTemplate(forms, count), { count, ...values });
}

function getLookupValue<T extends string>(lookup: Record<T, string>, key: T | string, fallback: string): string {
  return Object.prototype.hasOwnProperty.call(lookup, key) ? lookup[key as T] : fallback;
}

function formatBlockIdList(blockIds: readonly string[]): string {
  return `[${blockIds.join(", ")}]`;
}

// Returns the text around the block list too, so the banner can fit the list to its width.
function formatListedBlocks(template: string, key: string, blocks: readonly string[]) {
  const text = formatTemplate(template, { [key]: blocks.length === 1 ? blocks[0] : formatBlockIdList(blocks) });
  const at = template.indexOf(`{${key}}`);
  if (blocks.length < 2 || at < 0) return { text };
  return { text, listedBlocks: {
    before: template.slice(0, at), blocks, after: template.slice(at + key.length + 2),
    summary: formatTemplate(catalog.preview.supportBlockListCount, { count: blocks.length }),
  } };
}

function formatDimensionChangeAxis(
  countA: number,
  sideA: string,
  countB: number,
  sideB: string,
  pairedSides: string,
  singleSideTemplate: string,
  pairedSidesTemplate: string,
): string | null {
  if (countA <= 0 && countB <= 0) return null;
  if (countA > 0 && countB > 0) {
    return formatTemplate(pairedSidesTemplate, {
      count: countA === countB ? countA : `{${countA}|${countB}}`,
      sides: countA === countB ? pairedSides : `{${sideA}|${sideB}}`,
    });
  }
  return formatTemplate(singleSideTemplate, {
    count: countA > 0 ? countA : countB,
    side: countA > 0 ? sideA : sideB,
  });
}

function formatDimensionChangeLines(
  edges: { left: number; right: number; top: number; bottom: number },
  singleSideTemplate: string,
  pairedSidesTemplate: string,
): string {
  return [
    formatDimensionChangeAxis(
      edges.left,
      catalog.parsing.cropSideLeft,
      edges.right,
      catalog.parsing.cropSideRight,
      catalog.parsing.cropSidesLeftRight,
      singleSideTemplate,
      pairedSidesTemplate,
    ),
    formatDimensionChangeAxis(
      edges.top,
      catalog.parsing.cropSideTop,
      edges.bottom,
      catalog.parsing.cropSideBottom,
      catalog.parsing.cropSidesTopBottom,
      singleSideTemplate,
      pairedSidesTemplate,
    ),
  ].filter((line): line is string => !!line).join("\n");
}

// Callers:
// - src/Index.tsx
// - src/components/ImageColorNotice.tsx
// - src/components/PanelImagePreview.tsx
// - src/lib/colorGridParsing.ts
export enum PaletteNoticeKind {
  Freeform = "freeform",
  SizeError = "size_error",
  UnsupportedPaletteColors = "unsupported_palette_colors",
  ConvertedPaletteColors = "converted_palette_colors",
  ScaledImage = "scaled_image",
  CroppedImage = "cropped_image",
  CroppedImageRemovedPixels = "cropped_image_removed_pixels",
  PaddedImage = "padded_image",
  PaddedImageAddedPixels = "padded_image_added_pixels",
  ReducedUniqueColors = "reduced_unique_colors",
  LossyFormatHint = "lossy_format_hint",
}

// Callers:
// - src/Index.tsx
// - src/components/ImageColorNotice.tsx
// - src/components/PanelImagePreview.tsx
// - src/lib/colorGridParsing.ts
// - src/lib/colorGridParsingCore.ts
// - src/lib/tileParsingWorkerClient.ts
// - src/lib/tileParsingWorkerTypes.ts
export type PaletteNotice =
  | { kind: PaletteNoticeKind.Freeform; tone: "info" | "warning" | "error"; text: string }
  | { kind: PaletteNoticeKind.SizeError; width: number; height: number }
  | { kind: PaletteNoticeKind.UnsupportedPaletteColors; colors: number[]; restrictedPalette: boolean }
  | { kind: PaletteNoticeKind.ConvertedPaletteColors; convertedCount: number; totalInputColorCount: number; allInputColorsValid: boolean }
  | { kind: PaletteNoticeKind.ScaledImage; width: number; height: number; outputWidth: number; factor: number; upscaled: boolean }
  | { kind: PaletteNoticeKind.CroppedImage; width: number; height: number }
  | { kind: PaletteNoticeKind.CroppedImageRemovedPixels; left: number; right: number; top: number; bottom: number }
  | { kind: PaletteNoticeKind.PaddedImage; width: number; height: number }
  | { kind: PaletteNoticeKind.PaddedImageAddedPixels; left: number; right: number; top: number; bottom: number }
  | { kind: PaletteNoticeKind.ReducedUniqueColors; fewerOutputColorCount: number }
  | { kind: PaletteNoticeKind.LossyFormatHint; formatLabel: string };

// Callers:
// - src/Index.tsx
// - src/components/ImageColorNotice.tsx
// - src/components/PackedBlockIcon.tsx
// - src/components/PanelColorBlockTable.tsx
// - src/components/PanelCredits.tsx
// - src/components/PanelCustomColors.tsx
// - src/components/PanelImagePreview.tsx
// - src/components/PresetFallbackDialog.tsx
// - src/components/PreviewMapHash.tsx
// - src/components/SecretsSettingsDialog.tsx
// - src/components/ToolbarBuildSettings.tsx
// - src/components/ToolbarFillerSettings.tsx
// - src/components/ToolbarPresetSettings.tsx
// - src/lib/colorGridParsing.ts
// - src/lib/colorGridParsingCore.ts
// - src/lib/tileParsing.worker.ts
export const messages = {
  locale: catalog.locale,
  common: { ...catalog.common, clearSelectionSymbol: "∅", missingTextureSymbol: "?" },
  app: catalog.app,
  blocks: {
    iceWaterTooltip: catalog.blocks.iceWaterTooltip,
    iceWaterOptionTitle(blockId: string): string {
      return `${blockId} - ${catalog.blocks.iceWaterTooltip}`;
    },
  },
  presets: {
    ...catalog.presets,
    fallbackKeep: (operator: "<" | ">", version: string) => `MC ${operator} ${version}`,
    displayName: (name: string) => getLookupValue(catalog.presets.displayNames, name, name),
    builtinTooltip(name: string): string | undefined {
      return Object.prototype.hasOwnProperty.call(catalog.presets.builtinTooltips, name)
        ? catalog.presets.builtinTooltips[name as keyof typeof catalog.presets.builtinTooltips]
        : undefined;
    },
  },
  supportMode: {
    label: catalog.supportMode.label,
    optionLabel(mode: SupportMode | string): string {
      return getLookupValue(catalog.supportMode.optionLabels, mode, mode);
    },
    tooltip(mode: SupportMode | string): string {
      return getLookupValue(catalog.supportMode.tooltips, mode, catalog.supportMode.selectedFallbackTooltip);
    },
  },
  buildMode: {
    partyMinHeightLabel: catalog.buildMode.partyMinHeightLabel,
    partyMinHeightTooltip: catalog.buildMode.partyMinHeightTooltip,
    partyMinHeightDuplicate: (mode: string) => formatTemplate(catalog.buildMode.partyMinHeightDuplicate, { mode }),
    joinTilesLabel: catalog.buildMode.joinTilesLabel,
    joinTilesTooltip: catalog.buildMode.joinTilesTooltip,
    joinedEndLimit: catalog.buildMode.joinedEndLimit,
    joinedTerrain: catalog.buildMode.joinedTerrain,
    joinedTooTall: catalog.buildMode.joinedTooTall,
    label: catalog.buildMode.label,
    staircaseGroupLabel: catalog.buildMode.staircaseGroupLabel,
    suppressGroupLabel: catalog.buildMode.suppressGroupLabel,
    crubTechLabel: catalog.buildMode.crubTechLabel,
    crubTechTooltip: catalog.buildMode.crubTechTooltip,
    latePairsGapLabel: catalog.buildMode.latePairsGapLabel,
    latePairsGapTooltip: catalog.buildMode.latePairsGapTooltip,
    layerGapLabel: catalog.buildMode.layerGapLabel,
    layerGapTooltip: catalog.buildMode.layerGapTooltip,
    mixStepsLabel: catalog.buildMode.mixStepsLabel,
    mixStepsTooltip: catalog.buildMode.mixStepsTooltip,
    keepSuppressExtrasLabel: catalog.buildMode.keepSuppressExtrasLabel,
    keepSuppressExtrasTooltip: catalog.buildMode.keepSuppressExtrasTooltip,
    centerOutLabel: catalog.buildMode.centerOutLabel,
    centerOutTooltip: catalog.buildMode.centerOutTooltip,
    buildAtWorldMinYLabel: catalog.buildMode.buildAtWorldMinYLabel,
    buildAtWorldMinYTooltip: catalog.buildMode.buildAtWorldMinYTooltip,
    waterLevelTooltip(shade: Shade.Dark | Shade.Flat | Shade.Light): string {
      return formatTemplate(catalog.buildMode.waterLevelTooltip, {
        shade,
        shadeName: catalog.buildMode.waterShadeNames[shade],
      });
    },
    waterLevelAriaLabel(shade: Shade.Dark | Shade.Flat | Shade.Light): string {
      return formatTemplate(catalog.buildMode.waterLevelAriaLabel, {
        shade,
        shadeName: catalog.buildMode.waterShadeNames[shade],
      });
    },
    paletteSeedLabel: catalog.buildMode.paletteSeedLabel,
    twoLayerDirectionTooltip(direction: SuppressStepDirection, centerOut = false): string {
      const template = direction === SuppressStepDirection.NorthToSouth || direction === SuppressStepDirection.SouthToNorth
        ? catalog.buildMode.twoLayerNorthSouthTooltip : catalog.buildMode.twoLayerDirectionTooltip;
      return formatTemplate(template, {
        clearScope: catalog.buildMode.twoLayerClearScope[centerOut ? "centerOut" : "oneWay"],
      });
    },
    stepDirectionLabel(direction: SuppressStepDirection, centerOut = false): string {
      return getStepDirectionLabel(direction, centerOut);
    },
    stepDirectionTooltip(direction: SuppressStepDirection, centerOut = false): string {
      return formatTemplate(catalog.buildMode.stepDirectionTooltip, {
        directionLabel: getStepDirectionLabel(direction, centerOut),
      });
    },
    stepDirectionAriaLabel(direction: SuppressStepDirection, centerOut = false): string {
      return formatTemplate(catalog.buildMode.stepDirectionAriaLabel, {
        directionLabel: getStepDirectionLabel(direction, centerOut),
      });
    },
    optionLabel(mode: BuildMode | string): string {
      return getLookupValue(catalog.buildMode.optionLabels, mode, mode);
    },
    tooltip(mode: BuildMode | string): string {
      return getLookupValue(catalog.buildMode.tooltips, mode, catalog.buildMode.selectedFallbackTooltip);
    },
  },
  fillers: {
    get growthCoverLabel(): string { return catalog.fillers.growthCoverLabel; },
    get growthCoverTooltip(): string { return catalog.fillers.growthCoverTooltip; },
    get growthCoverInvalid(): string { return catalog.fillers.growthCoverInvalid; },
    heading: catalog.fillers.heading,
    supportRequiresSupportWarning: catalog.fillers.supportRequiresSupportWarning,
    headingTooltip: catalog.fillers.headingTooltip,
    supportLabel: catalog.fillers.supportLabel,
    supportTooltip: catalog.fillers.supportTooltip,
    supportRequiredTooltip: catalog.fillers.supportRequiredTooltip,
    shadeLabel(isNorthRowOnly: boolean): string {
      return isNorthRowOnly ? catalog.fillers.nooblineLabel : catalog.fillers.shadeLabel;
    },
    shadeTooltip(isNorthRowOnly: boolean): string {
      return isNorthRowOnly ? catalog.fillers.nooblineTooltip : catalog.fillers.shadeTooltip;
    },
    shadeRequiredTooltip(isNorthRowOnly: boolean): string {
      return isNorthRowOnly ? catalog.fillers.nooblineRequiredTooltip : catalog.fillers.shadeRequiredTooltip;
    },
    crubTechBreakableLabel(includeSupport: boolean): string {
      return includeSupport ? catalog.fillers.crubTechSupportBreakableLabel : catalog.fillers.crubTechBreakableLabel;
    },
    crubTechBreakableTooltip: catalog.fillers.crubTechBreakableTooltip,
    crubTechBreakableRequiredTooltip: catalog.fillers.crubTechBreakableRequiredTooltip,
    crubTechPushableLabel(includeSupport: boolean): string {
      return includeSupport ? catalog.fillers.crubTechSupportPushableLabel : catalog.fillers.crubTechPushableLabel;
    },
    crubTechPushableTooltip: catalog.fillers.crubTechPushableTooltip,
    crubTechPushableRequiredTooltip: catalog.fillers.crubTechPushableRequiredTooltip,
    dominateVoidLabel: catalog.fillers.dominateVoidLabel,
    dominateVoidWarningLabel: catalog.fillers.dominateVoidWarningLabel,
    dominateVoidTooltip: catalog.fillers.dominateVoidTooltip,
    dominateVoidRequiredTooltip: catalog.fillers.dominateVoidRequiredTooltip,
    recessiveVoidLabel: catalog.fillers.recessiveVoidLabel,
    recessiveVoidWarningLabel: catalog.fillers.recessiveVoidWarningLabel,
    recessiveVoidTooltip: catalog.fillers.recessiveVoidTooltip,
    recessiveVoidRequiredTooltip: catalog.fillers.recessiveVoidRequiredTooltip,
    voidFillersWarningLabel: catalog.fillers.voidFillersWarningLabel,
    lateLabel: catalog.fillers.lateLabel,
    lateTooltip: catalog.fillers.lateTooltip,
    lateRequiredTooltip: catalog.fillers.lateRequiredTooltip,
  },
  table: {
    title: catalog.table.title,
    titleTooltip: catalog.table.titleTooltip,
    toggleIds: catalog.table.toggleIds,
    toggleNames: catalog.table.toggleNames,
    toggleOptions: catalog.table.toggleOptions,
    toggleBlockDisplayTitle: catalog.table.toggleBlockDisplayTitle,
    blockDisplayMode(mode: BlockDisplayMode | string): string {
      return getLookupValue(catalog.table.blockDisplayLabels, mode, mode);
    },
    mcUnitsLabel: catalog.table.mcUnitsLabel,
    mcUnitsTooltip: catalog.table.mcUnitsTooltip,
    maxPerSplitLabel: catalog.table.maxPerSplitLabel,
    maxPerSplitTooltip: catalog.table.maxPerSplitTooltip,
    columnLabel(column: ColumnId | string): string {
      return getLookupValue(catalog.table.columnLabels, column, column);
    },
    columnSortTitle(column: ColumnId | string): string {
      return getLookupValue(catalog.table.columnSortTitles, column, "");
    },
    blockColumnResizeTitle(isExpanded: boolean): string {
      return isExpanded ? catalog.table.blockColumnResizeExpanded : catalog.table.blockColumnResizeCollapsed;
    },
    blockColumnResizeAriaLabel(isExpanded: boolean): string {
      return isExpanded ? catalog.table.blockColumnAriaExpanded : catalog.table.blockColumnAriaCollapsed;
    },
    unusedColorsLabel(count: number, restrictToPresetColors: boolean): string {
      return formatPlural(restrictToPresetColors ? catalog.table.unusedPresetColorsLabel : catalog.table.unusedColorsLabel, count);
    },
  },
  customColors: {
    title: catalog.customColors.title,
    tooltip: catalog.customColors.tooltip,
    ariaLabel: catalog.customColors.ariaLabel,
    customRgbOption: catalog.customColors.customRgbOption,
    blockLabel: catalog.customColors.blockLabel,
    blockPlaceholder: catalog.customColors.blockPlaceholder,
    usedInImage(count: number): string {
      return formatPlural(catalog.customColors.usedInImage, count);
    },
    unusedLabel(count: number): string {
      return formatPlural(catalog.customColors.unusedLabel, count);
    },
    channelLabel(channel: string): string {
      return channel.toUpperCase();
    },
  },
  upload: {
    title: catalog.upload.title,
    placeholder: catalog.upload.placeholder,
    showVsFillersToggle: catalog.upload.showVsFillersToggle,
    showVsFillersTooltip: catalog.upload.showVsFillersTooltip,
    copyImageUrlTitle: catalog.upload.copyImageUrlTitle,
    copiedImageUrlAlert: catalog.upload.copiedImageUrlAlert,
    sharedImageName: catalog.upload.sharedImageName,
    removeButton: catalog.upload.removeButton,
    cancelButton: catalog.upload.cancelButton,
    parsing: catalog.upload.parsing,
    parsingProgress(completed: number, total: number): string {
      return formatTemplate(catalog.upload.parsingProgress, { completed, total });
    },
    analyzing: catalog.upload.analyzing,
    analyzingProgress(completed: number, total: number): string {
      return formatTemplate(catalog.upload.analyzingProgress, { completed, total });
    },
    joining: catalog.upload.joining,
    fillerAnalysis: catalog.upload.fillerAnalysis,
    fillerAnalysisProgress(completed: number, total: number): string {
      return formatTemplate(catalog.upload.fillerAnalysisProgress, { completed, total });
    },
    materialAnalysis: catalog.upload.materialAnalysis,
    materialAnalysisProgress(completed: number, total: number): string {
      return formatTemplate(catalog.upload.materialAnalysisProgress, { completed, total });
    },
    placementAnalysis: catalog.upload.placementAnalysis,
    convertButton(isConverting: boolean, isZip: boolean): string {
      if (isConverting) return catalog.upload.convertButtonConverting;
      return isZip ? catalog.upload.convertButtonZip : catalog.upload.convertButtonNbt;
    },
    convertButtonLayerSplit(count: number): string {
      return formatTemplate(catalog.upload.convertButtonLayerSplit, { count });
    },
    convertButtonLayerSplitZip(count: number): string {
      return formatTemplate(catalog.upload.convertButtonLayerSplitZip, { count });
    },
    convertButtonLayerSplitTitle: catalog.upload.convertButtonLayerSplitTitle,
  },
  preview: {
    supportBlockListCount(count: number): string {
      return formatTemplate(catalog.preview.supportBlockListCount, { count });
    },
    mapArtHashLabel: "MapHash",
    autoPickSupports: catalog.preview.autoPickSupports,
    disableAutoSupports: catalog.preview.disableAutoSupports,
    autoSupportsEnabled: catalog.preview.autoSupportsEnabled,
    placementWarning(kind: keyof MessageCatalog["preview"]["placementWarnings"], blocks: readonly string[], support?: string,
      missingPlacements?: number, spreadable?: number) {
      const { text: description, listedBlocks } = formatListedBlocks(
        selectPluralTemplate(catalog.preview.placementWarnings[kind], blocks.length), "blocks", blocks);
      const blockIds = kind === "supportBlock" ? [...new Set(blocks.map(normalizeBlockId))] : null;
      const summary = missingPlacements ? formatPlural(catalog.preview.missingPlacementSupport, missingPlacements)
        : blockIds ? formatPlural(catalog.preview.nonAirSupport, blockIds.length, { block: blockIds[0] }) : null;
      return {
        text: summary ?? description,
        suggestSupportModes: !!missingPlacements,
        listedBlocks: summary ? undefined : listedBlocks,
        detail: [
          summary ? description : undefined,
          support && formatTemplate(catalog.preview.invalidSupportDetail, { support }),
          spreadable && formatPlural(catalog.preview.mushroomSpreadCount, spreadable),
        ].filter(Boolean).join("\n") || undefined,
      };
    },
    liftSupportWarning(support: string, count: number, blocks: readonly string[]) {
      return { text: formatPlural(catalog.preview.liftSupport, count, { support }),
        detail: formatTemplate(catalog.preview.liftSupportDetail, { blocks: blocks.join(", ") }) };
    },
    missingBlockAssignments(count: number): string {
      return formatPlural(catalog.preview.missingBlockAssignments, count);
    },
    northRowAlignmentInfo: catalog.preview.northRowAlignmentInfo,
    iceConversionInfo: catalog.preview.iceConversionInfo,
    eyeblossomWarning: catalog.preview.eyeblossomWarning,
    notInSelection: catalog.preview.notInSelection,
    noFillerNorthRowLine: catalog.preview.noFillerNorthRowLine,
    noFillerSuppressLine: catalog.preview.noFillerSuppressLine,
    noFillerInGridLine: catalog.preview.noFillerInGridLine,
    noFillerWarning(value: string, lines: string[]): string {
      return formatTemplate(catalog.preview.noFillerWarning, {
        value,
        lines: lines.join("\n"),
      });
    },
    crubTechBreakableInvalid(value: string, count: number): string {
      return formatPlural(catalog.preview.crubTechBreakableInvalid, count, { value });
    },
    crubTechPushableInvalid(value: string, count: number): string {
      return formatPlural(catalog.preview.crubTechPushableInvalid, count, { value });
    },
    crubTechBreakableBehaviorWarning(value: string, count: number): string {
      return formatPlural(catalog.preview.crubTechBreakableBehaviorWarning, count, { value });
    },
    crubTechPushableBehaviorWarning(value: string, count: number): string {
      return formatPlural(catalog.preview.crubTechPushableBehaviorWarning, count, { value });
    },
    waterSideSupportWarning(value: string, isInvalid: boolean): string {
      return formatTemplate(
        isInvalid ? catalog.preview.waterSideSupportInvalid : catalog.preview.waterSideSupportNotColorIdZero,
        { value },
      );
    },
    fragileSupportOverrideWarning({ ids: blocks, supports, specific }: { ids: string[]; supports: string[]; specific: boolean }) {
      const mixed = supports.length ? null : formatListedBlocks(catalog.preview.fragileSupportOverrideWarningMixed, "blockId", blocks);
      const text = mixed?.text ?? (specific ? formatTemplate(blocks.length === 1 ? catalog.preview.fragileSupportOverrideWarning
        : catalog.preview.fragileSupportOverrideWarningShared, { blockId: blocks[0], count: blocks.length }) : catalog.preview.chooseSupportBlock);
      // The shared text only counts the blocks; name them on hover.
      const detail = !mixed && specific && blocks.length > 1 ? blocks.join(", ") : undefined;
      return { text, listedBlocks: mixed?.listedBlocks, supports, invalid: true, detail };
    },
    vsFillerInvalid(label: string, value: string, noobPixels: number): string {
      return formatPlural(catalog.preview.vsFillerInvalid, noobPixels, {
        label,
        value,
      });
    },
    vsFillerRequired(label: string, pixels: number, isPluralLabel = false): string {
      return formatPlural(
        isPluralLabel ? catalog.preview.vsFillerRequiredPluralLabel : catalog.preview.vsFillerRequiredSingularLabel,
        pixels,
        {
        label,
        },
      );
    },
    vsFillersInvalid(values: [string, string], pixels: number): string {
      return formatPlural(catalog.preview.vsFillersInvalid, pixels, {
        first: values[0],
        second: values[1],
      });
    },
    lateFillerInvalid(value: string, count: number): string {
      return formatPlural(catalog.preview.lateFillerInvalid, count, {
        value,
      });
    },
    suppressNorthSouthWarning(mode: BuildMode, direction: SuppressStepDirection, centerOut = false): string {
      const template = buildModeUsesLayerGap(mode)
        ? catalog.preview.suppressTwoLayerNorthSouthWarning[centerOut ? "centerOut" : "oneWay"]
        : catalog.preview.suppressStepNorthSouthWarning;
      return formatTemplate(template, {
        modeLabel: getLookupValue(catalog.buildMode.optionLabels, mode, mode),
        directionLabel: centerOut ? "N↔S" : getStepDirectionLabel(direction, false),
      });
    },
    tileCount(count: number): string {
      return formatPlural(catalog.preview.tileCount, count);
    },
    uniqueColorCount(count: number): string {
      return formatPlural(catalog.preview.uniqueColorCount, count);
    },
    // A lower bound has no singular: "1+ materials".
    materialCount(count: number, atLeast = false): string {
      return atLeast ? formatTemplate(catalog.preview.materialCount.other, { count: `${count}+` }) : formatPlural(catalog.preview.materialCount, count);
    },
    materialCountPending: catalog.preview.materialCountPending,
    // Only the kinds that are used.
    materialBreakdown(materials: Record<"colorBlocks" | "supports" | "fillers", string[]>): string {
      return (["colorBlocks", "supports", "fillers"] as const).filter(kind => materials[kind].length > 0)
        .map(kind => formatTemplate(catalog.preview.materialBreakdown[kind], { count: materials[kind].length, blocks: materials[kind].join(", ") })).join("\n\n");
    },
    schematicHeight(height: number): string {
      return formatTemplate(catalog.preview.schematicHeight, { height });
    },
    suppressStepCount(count: number): string {
      return formatPlural(catalog.preview.suppressStepCount, count);
    },
    rangeButtonLabel(isStepRangeMode: boolean, isRowRangeMode: boolean): string {
      return isStepRangeMode ? catalog.preview.stepRangeButton : isRowRangeMode ? catalog.preview.rowRangeButton : catalog.preview.columnRangeButton;
    },
    westEastSlopeButton: catalog.preview.westEastSlopeButton,
    westEastSlopeTooltip: catalog.preview.westEastSlopeTooltip,
    westEastSlopeRunTitle: catalog.preview.westEastSlopeRunTitle,
    westEastSlopeRiseTitle: catalog.preview.westEastSlopeRiseTitle,
  },
  swatches: {
    transparent: catalog.swatches.transparent,
    shadeTooltip(hex: string, shade: Shade): string {
      return `${shade}: ${hex} | ${catalog.common.clickToCopy}`;
    },
  },
  dialogs: catalog.dialogs,
  credits: {
    ...catalog.credits,
    // Names and links are the same in every language.
    evModderName: "ÉvModder",
    evModderUrl: "https://www.youtube.com/@evmodder",
    pngToNbtName: "PNG-to-NBT",
    pngToNbtApiUrl: "./api/",
    mapToolsName: "MapTools",
    mapToolsUrl: "https://evmodder.net/EvMod/",
    crubleighName: "crubleigh",
    crubleighUrl: "https://www.youtube.com/@crubleigh",
    gu2t4vName: "Gu2t4v_",
    gu2t4vUrl: "https://youtube.com/@gust4v_",
    rebaneName: "Rebane",
    rebaneUrl: "https://rebane2001.com/",
    mapArtCraftName: "MapArtCraft",
    mapArtCraftUrl: "https://mike2b2t.github.io/mapartcraft/",
    evModderRoleParts: () => splitAtName(catalog.credits.evModderRole),
    rebaneRole(name: string): string {
      return formatTemplate(catalog.credits.rebaneRole, { name });
    },
    rebaneRoleParts: () => splitAtName(catalog.credits.rebaneRole),
  },
  parsing: {
    unableToCreateImageCanvas: catalog.parsing.unableToCreateImageCanvas,
    failedToDecodeImage: catalog.parsing.failedToDecodeImage,
    browserDecodeFailure: catalog.parsing.browserDecodeFailure,
    tiffNoImageData: catalog.parsing.tiffNoImageData,
    genericDecodeFailure: catalog.parsing.genericDecodeFailure,
    conversionFailed: catalog.parsing.conversionFailed,
    blockUnavailableInVersion(block: string, version: string): string {
      return formatTemplate(catalog.parsing.blockUnavailableInVersion, { block, version });
    },
    imageSizeNotice(width: number, height: number): PaletteNotice {
      return { kind: PaletteNoticeKind.SizeError, width, height };
    },
    imageSizePadActionText(width: number, height: number): string {
      return formatTemplate(catalog.parsing.imageSizePadAction, { width, height });
    },
    imageSizeCropActionText(width: number, height: number): string {
      return formatTemplate(catalog.parsing.imageSizeCropAction, { width, height });
    },
    imageSizePadInstead: catalog.parsing.imageSizePadInstead,
    imageSizeCropInstead: catalog.parsing.imageSizeCropInstead,
    unsupportedPaletteColorsNotice(colors: number[], restrictedPalette = false): PaletteNotice {
      return { kind: PaletteNoticeKind.UnsupportedPaletteColors, colors, restrictedPalette };
    },
    convertedPaletteColorsNotice(convertedCount: number, totalInputColorCount: number, allInputColorsValid = false): PaletteNotice {
      return { kind: PaletteNoticeKind.ConvertedPaletteColors, convertedCount, totalInputColorCount, allInputColorsValid };
    },
    scaledImageNotice(width: number, height: number, outputWidth: number): PaletteNotice {
      return { kind: PaletteNoticeKind.ScaledImage, width, height, outputWidth,
        factor: Math.max(width, outputWidth) / Math.min(width, outputWidth), upscaled: outputWidth > width };
    },
    croppedImageNotice(width: number, height: number): PaletteNotice {
      return { kind: PaletteNoticeKind.CroppedImage, width, height };
    },
    croppedImageRemovedPixelsNotice(left: number, right: number, top: number, bottom: number): PaletteNotice {
      return { kind: PaletteNoticeKind.CroppedImageRemovedPixels, left, right, top, bottom };
    },
    paddedImageNotice(width: number, height: number): PaletteNotice {
      return { kind: PaletteNoticeKind.PaddedImage, width, height };
    },
    paddedImageAddedPixelsNotice(left: number, right: number, top: number, bottom: number): PaletteNotice {
      return { kind: PaletteNoticeKind.PaddedImageAddedPixels, left, right, top, bottom };
    },
    reducedUniqueColorsNotice(fewerOutputColorCount: number): PaletteNotice {
      return { kind: PaletteNoticeKind.ReducedUniqueColors, fewerOutputColorCount };
    },
    lossyFormatHintNotice(formatLabel: string): PaletteNotice {
      return { kind: PaletteNoticeKind.LossyFormatHint, formatLabel };
    },
    errorNotice(text: string): PaletteNotice {
      return { kind: PaletteNoticeKind.Freeform, tone: "error", text };
    },
    get convertColorsUsing(): string { return catalog.parsing.convertColorsUsing; },
    get convertColors(): string { return catalog.parsing.convertColors; },
    mappedToMapPalette(count: number): string {
      return formatPlural(catalog.parsing.conversionSummary, count, { convertedCount: count, palette: catalog.parsing.minecraftMapPalette });
    },
    colorPaletteName(palette: InvalidColorsPalette | null, fullInputPalette: boolean): string {
      if (fullInputPalette) return palette === "current-flat"
        ? catalog.parsing.flatColorsPalette
        : catalog.dialogs.options.invalidColorsPalettes.full;
      return catalog.parsing.conversionPalettes[palette ?? "full"];
    },
    noticeText(notice: PaletteNotice, palette: InvalidColorsPalette | null = null, fullInputPalette = false, displayPalette = palette): string {
      switch (notice.kind) {
        case PaletteNoticeKind.Freeform:
          return notice.text;
        case PaletteNoticeKind.SizeError:
          return catalog.parsing.imageSizeError;
        case PaletteNoticeKind.UnsupportedPaletteColors: {
          const template = notice.restrictedPalette ? catalog.parsing.colorsOutsideCurrentPalette : catalog.parsing.unsupportedPaletteColors;
          return formatPlural(template, notice.colors.length);
        }
        case PaletteNoticeKind.ConvertedPaletteColors: {
          if (palette === "current-flat" && notice.allInputColorsValid) {
            return formatPlural(catalog.parsing.changedValidMapColors, notice.convertedCount);
          }
          return formatPlural(catalog.parsing.conversionSummary, notice.convertedCount, {
            convertedCount: notice.convertedCount,
            palette: messages.parsing.colorPaletteName(displayPalette, fullInputPalette),
          });
        }
        case PaletteNoticeKind.ScaledImage:
          return formatTemplate(notice.upscaled ? catalog.parsing.upscaledImage : catalog.parsing.downscaledImage,
            { width: notice.width, height: notice.height, factor: notice.factor,
              outputWidth: notice.outputWidth, outputHeight: Math.round(notice.height * notice.outputWidth / notice.width) });
        case PaletteNoticeKind.CroppedImage:
          return formatTemplate(catalog.parsing.croppedImage, {
            width: notice.width,
            height: notice.height,
          });
        case PaletteNoticeKind.CroppedImageRemovedPixels:
          return formatDimensionChangeLines(
            notice,
            catalog.parsing.cropRemovedSingleSide,
            catalog.parsing.cropRemovedPairedSides,
          );
        case PaletteNoticeKind.PaddedImage:
          return formatTemplate(catalog.parsing.paddedImage, {
            width: notice.width,
            height: notice.height,
          });
        case PaletteNoticeKind.PaddedImageAddedPixels:
          return formatDimensionChangeLines(
            notice,
            catalog.parsing.padAddedSingleSide,
            catalog.parsing.padAddedPairedSides,
          );
        case PaletteNoticeKind.ReducedUniqueColors:
          return formatPlural(catalog.parsing.reducedUniqueColors, notice.fewerOutputColorCount, {
            count: notice.fewerOutputColorCount,
          });
        case PaletteNoticeKind.LossyFormatHint:
          return formatTemplate(catalog.parsing.lossyFormatHint, { formatLabel: notice.formatLabel });
      }
    },
    noticeTone(notice: PaletteNotice): "info" | "warning" | "error" {
      switch (notice.kind) {
        case PaletteNoticeKind.ScaledImage:
          return notice.upscaled ? "error" : "warning";
        case PaletteNoticeKind.Freeform:
          return notice.tone;
        case PaletteNoticeKind.SizeError:
        case PaletteNoticeKind.UnsupportedPaletteColors:
        case PaletteNoticeKind.CroppedImageRemovedPixels:
        case PaletteNoticeKind.PaddedImageAddedPixels:
        case PaletteNoticeKind.ReducedUniqueColors:
          return "error";
        case PaletteNoticeKind.CroppedImage:
        case PaletteNoticeKind.PaddedImage:
        case PaletteNoticeKind.ConvertedPaletteColors:
        case PaletteNoticeKind.LossyFormatHint:
          return "warning";
      }
    },
    bannerTone(notices: PaletteNotice[]): "info" | "warning" | "error" {
      if (notices.some(notice =>
        notice.kind === PaletteNoticeKind.SizeError ||
        notice.kind === PaletteNoticeKind.UnsupportedPaletteColors ||
        (notice.kind === PaletteNoticeKind.Freeform && notice.tone === "error")
      )) {
        return "error";
      }
      if (notices.length > 0) return "warning";
      return "info";
    },
  },
} as const;
