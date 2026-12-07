/**
 * Notices about an imported image, worded on the main thread so that the parsing worker carries no translations.
 *
 * Public API:
 * - PaletteNoticeKind
 * - PaletteNotice
 *
 * Callers:
 * - src/Index.tsx
 * - src/components/ImageColorNotice.tsx
 * - src/components/PanelImagePreview.tsx
 * - src/lib/colorGridParsing.ts
 * - src/lib/colorGridParsingCore.ts
 * - src/lib/messages.ts
 * - src/lib/tileParsing.worker.ts
 * - src/lib/tileParsingWorkerClient.ts
 * - src/lib/tileParsingWorkerTypes.ts
 */
// Callers:
// - src/Index.tsx
// - src/components/ImageColorNotice.tsx
// - src/components/PanelImagePreview.tsx
// - src/lib/colorGridParsing.ts
// - src/lib/colorGridParsingCore.ts
// - src/lib/messages.ts
// - src/lib/tileParsing.worker.ts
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
// - src/lib/messages.ts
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
