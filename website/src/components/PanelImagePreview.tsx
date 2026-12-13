/**
 * Public API:
 * - PanelImagePreview()
 *
 * Callers:
 * - src/Index.tsx
 */
import { Fragment, lazy, Suspense, useLayoutEffect, useRef, useState, type MouseEvent, type MutableRefObject, type ReactNode, type RefObject } from "react";
import type { ColorGrid } from "@/types/color";
import { SupportMode } from "@/types/ui";
import { Trash2 } from "lucide-react";
import { WEST_EAST_SLOPE_LIMITS, type InvalidDimensionsStrategy, type InvalidColorsPalette } from "@/data/defaultSettings";
import { ImageColorNotice, isColorCorrectionNotice } from "@/components/ImageColorNotice";
import { NumberField } from "@/components/NumberField";
import { PreviewCanvas } from "@/components/PreviewCanvas";
import type { PreviewPixelMask, PreviewPixelReplacement } from "@/lib/previewImageEdits";
import { getTargetTileDimensions } from "@/lib/colorGridParsing";
import type { InputPaletteEquivalence } from "@/lib/colorGridParsingCore";
import { messages } from "@/lib/messages";
import { PaletteNoticeKind, type PaletteNotice } from "@/types/paletteNotice";
import {
  DESTRUCTIVE_SWATCH_SIZED_ICON_BUTTON_CLASS,
  MUTED_INLINE_TOGGLE_CONTROL_CLASS,
  PANEL_TITLE_TEXT_CLASS,
  PREVIEW_WARNING_FRAME_CLASS,
} from "@/data/uiClasses";

const PreviewMapHash = lazy(() => import("./PreviewMapHash"));
// The hash and an invisible same-length stand-in share one grid cell,
// so the row keeps its height while the hash loads or is unavailable (several tiles, custom colors).
const MAP_HASH_ROW_CLASS = "flex min-w-0 items-baseline gap-1 overflow-x-auto whitespace-nowrap font-mono text-[11px] tracking-tight [grid-area:1/1]";

type PlacementWarningKind = Parameters<typeof messages.preview.placementWarning>[0];

// The margin and the space after each stat make up the gap between them.
const PREVIEW_STAT_CLASS = "mr-[0.8em] whitespace-nowrap text-foreground";

type ListedBlocks = { before: string; blocks: readonly string[]; after: string; summary: string };

type PreviewWarning = {
  text: string;
  invalid: boolean;
  // Shown for the whole image; it concerns none of the selected tiles.
  inactive?: boolean;
  detail?: string;
  listedBlocks?: ListedBlocks;
};

type PaletteNoticeGroup = {
  notices: PaletteNotice[];
  containerTone: "info" | "warning" | "error";
};

type PanelImagePreviewProps = {
  fileRef: RefObject<HTMLInputElement | null>;
  imageData: ImageData | null;
  originalImageDimensions: { width: number; height: number } | null;
  previewPixelReplacements: readonly PreviewPixelReplacement[];
  previewVisiblePixelMask: PreviewPixelMask | null;
  imageName: string;
  // Keeps the MapHash row's space whenever MapHash is enabled for the shown image.
  reserveMapHash: boolean;
  // Selected tiles, or all tiles, in row order.
  hashGrids: readonly ColorGrid[] | null;
  onCopyHash: (hash: string, position: { x: number; y: number }) => void;
  handleFile: (file: File) => void;
  canCopyImageShareUrl: boolean;
  copyImageShareUrl: () => Promise<void>;
  showVsFillersInPreviewToggle: boolean;
  showVsFillersInPreview: boolean;
  setShowVsFillersInPreview: (value: boolean) => void;
  paletteNotices: PaletteNotice[];
  onResolveInvalidDimensions: (strategy: InvalidDimensionsStrategy) => void;
  onResolveInvalidColors?: (palette: InvalidColorsPalette) => void;
  inputColorsPalette: InvalidColorsPalette | null;
  inputPaletteEquivalence: InputPaletteEquivalence;
  fullInputPalette: boolean;
  hasPresetColors: boolean;
  imageValid: boolean;
  missingBlockCount: number;
  eyeblossomWarning: PreviewWarning | null;
  noFillerWarning: { text: string; blocking: boolean; inactive?: boolean } | null;
  suppressNorthSouthWarning: string | null;
  liftSupportWarning: PreviewWarning | null;
  waterSideSupportWarning: PreviewWarning | null;
  fragileSupportOverrideWarning: ReturnType<typeof messages.preview.fragileSupportOverrideWarning> | null;
  onSelectSupport: (block: string) => void;
  autoPickSupports: boolean;
  setAutoPickSupports: (enabled: boolean) => void;
  placementWarnings: (PreviewWarning & { kind: PlacementWarningKind; world: boolean; suggestSupportModes: boolean; canSelectPodzol?: boolean })[];
  supportModeFix: { select: (mode: SupportMode) => void; fragile: boolean; all: boolean };
  vsFillerWarning: PreviewWarning | null;
  lateFillerWarning: PreviewWarning | null;
  showNorthRowAlignmentInfo: boolean;
  canGenerate: boolean;
  joinedExportSettings?: {
    enabled: boolean; eligible: boolean; setEnabled: (enabled: boolean) => void;
    height: number | null; hasTransparency: boolean;
  };
  imageHasWater: boolean;
  selectionHasWater: boolean;
  usesIceForWater: boolean;
  clearImage: () => void;
  handleConvertAndDownload: () => void;
  showLayerSplitButton: boolean;
  handleLayerSplitConvertAndDownload: () => void;
  layerSplitButtonLabel: string;
  converting: boolean;
  generateButtonLabel: string;
  busy: boolean;
  busyText: string | null;
  showUsageInfo: boolean;
  numUniqueColorShadesForPart: number;
  materialBreakdown: Record<"colorBlocks" | "supports" | "fillers", string[]>;
  // The supports and fillers are not counted yet.
  materialsPending: boolean;
  schematicHeight: number | null;
  suppressStepCount: number | null;
  showRangeControls: boolean;
  showTileSelection: boolean;
  tileRows: number;
  tileCols: number;
  selectedTileIndices: ReadonlySet<number>;
  onTileSelection: (tileIndex: number, modifiers: { shiftKey: boolean; metaKey: boolean; ctrlKey: boolean }) => void;
  colRangeEnabled: boolean;
  setColRangeEnabled: (value: boolean | ((value: boolean) => boolean)) => void;
  isStepRangeMode: boolean;
  isRowRangeMode: boolean;
  colStart: number;
  colEnd: number;
  maxRangeIndex: number;
  colStartRef: MutableRefObject<number>;
  colEndRef: MutableRefObject<number>;
  setColStart: (value: number) => void;
  setColEnd: (value: number) => void;
  showWestEastSlopeControls: boolean;
  westEastSlopeEnabled: boolean;
  setWestEastSlopeEnabled: (value: boolean | ((value: boolean) => boolean)) => void;
  westEastSlopeRun: number;
  setWestEastSlopeRun: (value: number) => void;
  westEastSlopeRise: number;
  setWestEastSlopeRise: (value: number) => void;
};

// Shows as many blocks as fit on one line, then +N to expand. A list that cannot show any block collapses to the summary.
function FittedBlockList({ before, blocks, after, summary, onSelect, selectable }: ListedBlocks & {
  onSelect?: (id: string) => void;
  selectable?: readonly string[];
}) {
  const line = useRef<HTMLSpanElement>(null);
  const probe = useRef<HTMLSpanElement>(null);
  const [count, setCount] = useState(0);
  const [expanded, setExpanded] = useState(false);
  useLayoutEffect(() => {
    if (expanded) return;
    const container = line.current!, sample = probe.current!;
    const measure = () => {
      const width = container.getBoundingClientRect().width;
      const fits = (n: number, prefix = before) => {
        const rest = n < blocks.length ? `${n ? ", " : ""}+${blocks.length - n}` : "";
        sample.textContent = `${prefix}[${n ? blocks.slice(0, n).join(", ") + rest : summary}]${after}`;
        return sample.getBoundingClientRect().width <= width;
      };
      const most = (prefix?: string) => {
        if (fits(blocks.length, prefix)) return blocks.length;
        let lo = 0, hi = blocks.length - 1;
        while (lo < hi) {
          const mid = Math.ceil((lo + hi) / 2);
          if (fits(mid, prefix)) lo = mid;
          else hi = mid - 1;
        }
        return lo;
      };
      // A list whose summary does not fit beside the text wraps, and has the next line to fill.
      setCount(most() || (fits(0) ? 0 : most(before.slice(before.lastIndexOf(" ") + 1))));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    document.fonts.addEventListener("loadingdone", measure);
    return () => { observer.disconnect(); document.fonts.removeEventListener("loadingdone", measure); };
  }, [before, after, blocks, summary, expanded]);
  const visible = expanded ? blocks.length : count;
  return <span ref={line} className="relative block">
    {!expanded && <span aria-hidden="true" className="pointer-events-none invisible absolute inset-0 overflow-hidden">
      <span ref={probe} className="inline-block whitespace-nowrap" />
    </span>}
    {before}<span className={expanded ? undefined : "whitespace-nowrap"}>[{blocks.slice(0, visible).map((id, i) => <Fragment key={id}>{i > 0 && ", "}{onSelect && (!selectable || selectable.includes(id))
      ? <button type="button" className="underline underline-offset-2 hover:text-foreground" onClick={() => onSelect(id)}>{id}</button> : id}</Fragment>)}
    {visible < blocks.length && <>{visible > 0 && ", "}<button type="button"
      className={`hover:text-foreground ${visible ? "" : "underline underline-offset-2"}`}
      onClick={() => setExpanded(true)}>{visible ? `+${blocks.length - visible}` : summary}</button></>}]</span>{after}
  </span>;
}

function WarningBanner({
  text,
  tone,
  invalid = false,
  inactive = false,
  warningHeadline = false,
  detail,
  listedBlocks,
  listedChoices,
  supportChoices,
  onSelectSupport,
  children,
}: {
  text: string;
  // notice: a reminder of work to do in the game, which nothing on the site resolves.
  tone: "error" | "warning" | "notice" | "muted";
  invalid?: boolean;
  inactive?: boolean;
  warningHeadline?: boolean;
  detail?: string;
  listedBlocks?: ListedBlocks;
  // Listed blocks that select a support when clicked.
  listedChoices?: readonly string[];
  supportChoices?: readonly string[];
  onSelectSupport?: (block: string) => void;
  children?: ReactNode;
}) {
  const className =
    tone === "error"
      ? "mt-2 bg-destructive/25 border-2 border-destructive/50 rounded p-2"
      : tone === "warning"
        ? `mt-2 rounded p-2 ${PREVIEW_WARNING_FRAME_CLASS}`
        : "mt-2 bg-muted/30 border border-border rounded p-2";
  const textClassName =
    tone === "muted"
      ? "text-muted-foreground"
      : tone === "error" || invalid ? "text-destructive-text" : "text-warning-text";
  const headlineEnd = warningHeadline ? text.indexOf("\n") : -1;

  return (
    <div className={`${className}${inactive ? " opacity-50" : ""}`}
      title={inactive ? [messages.preview.notInSelection, detail].filter(Boolean).join("\n") : detail}>
      <p className={`text-xs font-medium whitespace-pre-line break-words ${textClassName}`}>
        {listedBlocks ? <FittedBlockList key={text} {...listedBlocks}
          onSelect={listedChoices?.length ? onSelectSupport : undefined} selectable={listedChoices} /> : headlineEnd < 0 ? text : <>
          <span className="text-warning-text">{text.slice(0, headlineEnd)}</span>
          {text.slice(headlineEnd)}
        </>}
        {supportChoices?.length === 1 && <> <button type="button" className="underline underline-offset-2 hover:text-foreground"
          onClick={() => onSelectSupport?.(supportChoices[0])}>{supportChoices[0]}</button></>}
        {supportChoices && supportChoices.length > 1 && <>:<FittedBlockList key={supportChoices.join()} before="" blocks={supportChoices} after=""
          summary={messages.preview.supportBlockListCount(supportChoices.length)} onSelect={onSelectSupport} /></>}
        {children}
      </p>
    </div>
  );
}

type ImageSizeActionsProps = {
  width: number;
  height: number;
  currentMode?: InvalidDimensionsStrategy;
  onResolveInvalidDimensions: (strategy: InvalidDimensionsStrategy) => void;
};

// Offers only modes that would reshape this image: cropping cannot help a side under 128, and neither helps a zero size.
function ImageSizeActions({ width, height, currentMode, onResolveInvalidDimensions }: ImageSizeActionsProps) {
  const padded = getTargetTileDimensions(width, height, "pad");
  const cropped = getTargetTileDimensions(width, height, "crop");
  const actions: { mode: InvalidDimensionsStrategy; text: string }[] = [];
  if (currentMode !== "pad" && (padded.width !== width || padded.height !== height)) {
    actions.push({ mode: "pad", text: currentMode ? messages.parsing.imageSizePadInstead : messages.parsing.imageSizePadActionText(padded.width, padded.height) });
  }
  if (currentMode !== "crop" && (cropped.width !== width || cropped.height !== height)) {
    actions.push({ mode: "crop", text: currentMode ? messages.parsing.imageSizeCropInstead : messages.parsing.imageSizeCropActionText(cropped.width, cropped.height) });
  }
  if (actions.length === 0) return null;

  return (
    <span className={currentMode ? "text-warning-text" : "block text-xs font-medium text-warning-text"}>
      {currentMode && " "}
      {actions.map((action, index) => (
        <Fragment key={action.mode}>
          {index > 0 && " | "}
          <button
            type="button"
            className="underline underline-offset-2 hover:text-foreground"
            onClick={() => onResolveInvalidDimensions(action.mode)}
          >
            {currentMode ? `(${action.text})` : action.text}
          </button>
        </Fragment>
      ))}
    </span>
  );
}

// Header notice kind -> the detail notice that belongs in the same banner as it.
const RESIZE_NOTICE_DETAIL_KINDS: Partial<Record<PaletteNoticeKind, PaletteNoticeKind>> = {
  [PaletteNoticeKind.CroppedImage]: PaletteNoticeKind.CroppedImageRemovedPixels,
  [PaletteNoticeKind.PaddedImage]: PaletteNoticeKind.PaddedImageAddedPixels,
};

function groupPaletteNotices(paletteNotices: readonly PaletteNotice[]): PaletteNoticeGroup[] {
  const groups: PaletteNoticeGroup[] = [];
  let currentNonResizeGroup: PaletteNotice[] = [];

  const flushCurrentNonResizeGroup = () => {
    if (currentNonResizeGroup.length === 0) return;
    groups.push({
      notices: currentNonResizeGroup,
      containerTone: messages.parsing.bannerTone(currentNonResizeGroup),
    });
    currentNonResizeGroup = [];
  };

  for (let index = 0; index < paletteNotices.length; ++index) {
    const notice = paletteNotices[index];
    if (notice.kind === PaletteNoticeKind.SizeError) {
      flushCurrentNonResizeGroup();
      groups.push({ notices: [notice], containerTone: "error" });
      continue;
    }
    const detailKind = notice ? RESIZE_NOTICE_DETAIL_KINDS[notice.kind] : undefined;
    if (detailKind !== undefined) {
      flushCurrentNonResizeGroup();
      const notices: PaletteNotice[] = [notice];
      if (paletteNotices[index + 1]?.kind === detailKind) notices.push(paletteNotices[++index]);
      groups.push({ notices, containerTone: "warning" });
      continue;
    }

    currentNonResizeGroup.push(notice);
  }

  flushCurrentNonResizeGroup();
  return groups;
}

// Callers:
// - src/Index.tsx
export function PanelImagePreview({
  fileRef,
  imageData,
  originalImageDimensions,
  previewPixelReplacements,
  previewVisiblePixelMask,
  imageName,
  reserveMapHash,
  hashGrids,
  onCopyHash,
  handleFile,
  canCopyImageShareUrl,
  copyImageShareUrl,
  showVsFillersInPreviewToggle,
  showVsFillersInPreview,
  setShowVsFillersInPreview,
  paletteNotices,
  onResolveInvalidDimensions,
  onResolveInvalidColors,
  inputColorsPalette,
  inputPaletteEquivalence,
  fullInputPalette,
  hasPresetColors,
  imageValid,
  missingBlockCount,
  eyeblossomWarning,
  noFillerWarning,
  suppressNorthSouthWarning,
  liftSupportWarning,
  waterSideSupportWarning,
  fragileSupportOverrideWarning,
  onSelectSupport,
  autoPickSupports,
  setAutoPickSupports,
  placementWarnings,
  supportModeFix,
  vsFillerWarning,
  lateFillerWarning,
  showNorthRowAlignmentInfo,
  canGenerate,
  joinedExportSettings,
  imageHasWater,
  selectionHasWater,
  usesIceForWater,
  clearImage,
  handleConvertAndDownload,
  showLayerSplitButton,
  handleLayerSplitConvertAndDownload,
  layerSplitButtonLabel,
  converting,
  generateButtonLabel,
  busy,
  busyText,
  showUsageInfo,
  numUniqueColorShadesForPart,
  materialBreakdown,
  materialsPending,
  schematicHeight,
  suppressStepCount,
  showRangeControls,
  showTileSelection,
  tileRows,
  tileCols,
  selectedTileIndices,
  onTileSelection,
  colRangeEnabled,
  setColRangeEnabled,
  isStepRangeMode,
  isRowRangeMode,
  colStart,
  colEnd,
  maxRangeIndex,
  colStartRef,
  colEndRef,
  setColStart,
  setColEnd,
  showWestEastSlopeControls,
  westEastSlopeEnabled,
  setWestEastSlopeEnabled,
  westEastSlopeRun,
  setWestEastSlopeRun,
  westEastSlopeRise,
  setWestEastSlopeRise,
}: PanelImagePreviewProps) {
  const tileGridRef = useRef<HTMLDivElement>(null);
  const hoveredTileRef = useRef<Element | null>(null);
  const previewAspectRatio = imageData ? `${imageData.width} / ${imageData.height}` : "1 / 1";
  // Red detail text (such as cropped pixels) is not itself a blocking error.
  const visiblePaletteNotices = imageValid
    ? paletteNotices
    : paletteNotices.filter(notice => messages.parsing.bannerTone([notice]) === "error");
  const paletteNoticeGroups = groupPaletteNotices(visiblePaletteNotices.filter(notice => !isColorCorrectionNotice(notice)));
  // Align the visible title glyph center with toolbar labels, not just the CSS line box.
  const titleClassName = `${PANEL_TITLE_TEXT_CLASS} inline-flex h-3.5 items-center`;
  const headerActionInsetClassName = imageData
    ? showVsFillersInPreviewToggle ? "pr-36" : "pr-8"
    : showVsFillersInPreviewToggle ? "pr-28" : "";

  function getPreviewTileIndex(e: MouseEvent<HTMLCanvasElement>): number {
    const rect = e.currentTarget.getBoundingClientRect();
    const col = Math.min(tileCols - 1, Math.max(0, Math.floor((e.clientX - rect.left) * tileCols / rect.width)));
    const row = Math.min(tileRows - 1, Math.max(0, Math.floor((e.clientY - rect.top) * tileRows / rect.height)));
    return row * tileCols + col;
  }

  // Update only the two affected tiles, without rerendering the panel on mouse movement.
  function setHoveredTile(tile: Element | null) {
    if (hoveredTileRef.current === tile) return;
    hoveredTileRef.current?.removeAttribute("data-hovered");
    tile?.setAttribute("data-hovered", "");
    hoveredTileRef.current = tile;
  }

  // A joined build's height limits, shown on the height itself in a warning frame.
  // All supported releases have 256 build layers in the End and 384 in the Overworld.
  const joinedHeight = joinedExportSettings?.enabled ? joinedExportSettings.height : null;
  const heightNotes = joinedHeight === null ? [] : [
    joinedHeight > 384 ? messages.buildMode.joinedTooTall : joinedHeight > 256 ? messages.buildMode.joinedEndLimit : "",
    joinedHeight > 256 && joinedExportSettings!.hasTransparency ? messages.buildMode.joinedTerrain : "",
  ].filter(Boolean);
  const heightTone = joinedHeight !== null && (joinedHeight > 384 || joinedHeight > 256 && joinedExportSettings!.hasTransparency)
    ? "text-destructive-text" : heightNotes.length ? "text-warning-text" : "text-foreground";

  // A block with several uses is listed under each, and counts once.
  const materialCount = new Set(Object.values(materialBreakdown).flat()).size;

  return (
    <section className="bg-card border border-border rounded-md p-2">
      <div className="relative mb-0.5 h-[34px]">
        <div className={`relative -top-[4.5px] min-w-0 pt-px ${headerActionInsetClassName}`}>
          <h2 className={titleClassName}>
            {canCopyImageShareUrl ? (
              <button
                type="button"
                className="bg-transparent p-0 border-0 text-left hover:underline decoration-dotted underline-offset-2"
                onClick={() => { void copyImageShareUrl(); }}
                title={messages.upload.copyImageUrlTitle}
              >
                {messages.upload.title}
              </button>
            ) : messages.upload.title}
          </h2>
        </div>
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className={`absolute bottom-0 left-0 right-0 flex items-center cursor-pointer text-left text-[11px] leading-none text-primary font-mono truncate ${headerActionInsetClassName} ${
            imageName ? "" : "invisible"
          }`}
          aria-hidden={imageName ? undefined : true}
        >
          {imageName || "\u00A0"}
        </button>
        <div className="absolute right-0 top-0 inline-flex min-w-0 items-center gap-1.5">
          {showVsFillersInPreviewToggle && (
            <label
              className={MUTED_INLINE_TOGGLE_CONTROL_CLASS}
              title={messages.upload.showVsFillersTooltip}
            >
              <span>{messages.upload.showVsFillersToggle}</span>
              <input
                type="checkbox"
                checked={showVsFillersInPreview}
                onChange={e => setShowVsFillersInPreview(e.target.checked)}
                className="h-3.5 w-3.5"
              />
            </label>
          )}
          {showVsFillersInPreviewToggle && imageData && <span aria-hidden="true" className="vertical-separator" />}
          {imageData && (
            <button
              type="button"
              className={`${DESTRUCTIVE_SWATCH_SIZED_ICON_BUTTON_CLASS} h-7 w-7`}
              onClick={clearImage}
              title={busy ? messages.upload.cancelButton : messages.upload.removeButton}
              aria-label={busy ? messages.upload.cancelButton : messages.upload.removeButton}
            >
              <Trash2 size={14} strokeWidth={2.1} />
            </button>
          )}
        </div>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={e => {
          const file = e.target.files?.[0];
          // Cleared so that picking the same file again, after editing it, loads it again.
          e.target.value = "";
          if (file) handleFile(file);
        }}
      />
      <div className="w-full mx-auto">
        <div
          className={`relative rounded-md w-full border-2 border-dashed border-border transition-colors overflow-hidden flex items-center justify-center ${
            showTileSelection ? "" : "cursor-pointer hover:border-primary/50"
          }`}
          style={{ aspectRatio: previewAspectRatio }}
          onClick={() => {
            if (!showTileSelection) fileRef.current?.click();
          }}
          onDragOver={e => e.preventDefault()}
          onDrop={e => {
            e.preventDefault();
            const file = e.dataTransfer.files[0];
            if (file) handleFile(file);
          }}
        >
          {imageData ? (
            <>
              <PreviewCanvas
                imageData={imageData}
                pixelReplacements={previewPixelReplacements}
                visiblePixelMask={previewVisiblePixelMask}
                selectedTileIndices={selectedTileIndices}
                aria-hidden="true"
                className="absolute inset-0 w-full h-full"
                style={{ imageRendering: "pixelated" }}
                onMouseMove={e => {
                  if (!tileGridRef.current) return;
                  setHoveredTile(tileGridRef.current.children.item(getPreviewTileIndex(e)));
                }}
                onMouseLeave={() => setHoveredTile(null)}
                onClick={e => {
                  if (!showTileSelection || tileRows <= 0 || tileCols <= 0) return;
                  e.stopPropagation();
                  onTileSelection(getPreviewTileIndex(e), {
                    shiftKey: e.shiftKey,
                    metaKey: e.metaKey,
                    ctrlKey: e.ctrlKey,
                  });
                }}
              />
              {busy && busyText && (
                <div className="absolute inset-0 bg-card/35 backdrop-blur-[1px] pointer-events-none flex items-center justify-center">
                  <div className="inline-flex items-center gap-2 rounded-md border border-border/80 bg-card/90 px-3 py-1.5 text-[11px] text-foreground shadow-sm">
                    <span className="h-3.5 w-3.5 rounded-full border border-primary/25 border-t-primary animate-spin" />
                    {busyText}
                  </div>
                </div>
              )}
              {showTileSelection && tileRows > 0 && tileCols > 0 && (
                // Keep native image mouse actions; buttons remain available for keyboard selection.
                <div
                  ref={tileGridRef}
                  className="absolute inset-0 grid pointer-events-none"
                  style={{
                    gridTemplateColumns: `repeat(${tileCols}, minmax(0, 1fr))`,
                    gridTemplateRows: `repeat(${tileRows}, minmax(0, 1fr))`,
                  }}
                >
                  {Array.from({ length: tileRows * tileCols }, (_, index) => (
                    <button
                      key={index}
                      type="button"
                      className={`border border-black/15 transition-colors ${
                        selectedTileIndices.has(index)
                          ? "bg-primary/10 shadow-[inset_0_0_0_2px_hsl(var(--primary))]"
                          : "data-[hovered]:bg-primary/5 focus-visible:bg-primary/5"
                      }`}
                      aria-label={messages.preview.tileLabel(index + 1)}
                      aria-pressed={selectedTileIndices.has(index)}
                      onClick={e => {
                        e.stopPropagation();
                        onTileSelection(index, {
                          shiftKey: e.shiftKey,
                          metaKey: e.metaKey,
                          ctrlKey: e.ctrlKey,
                        });
                      }}
                    />
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="flex flex-col items-center justify-center gap-2 px-3 text-center">
              {busy && busyText ? (
                <>
                  <span className="h-4 w-4 rounded-full border border-primary/25 border-t-primary animate-spin" />
                  <p className="text-xs text-muted-foreground">{busyText}</p>
                </>
              ) : (
                // Its click reaches the box around it, which opens the file picker.
                <button type="button" className="text-sm text-muted-foreground">{messages.upload.placeholder}</button>
              )}
            </div>
          )}
        </div>
      </div>

      {reserveMapHash && <div className="mt-2 grid">
        <div aria-hidden="true" className={`invisible ${MAP_HASH_ROW_CLASS}`}>
          <span>{messages.preview.mapArtHashLabel}:</span><span>00000000-0000-0000-0000-000000000000</span>
        </div>
        {hashGrids && <Suspense fallback={null}><PreviewMapHash grids={hashGrids} onCopy={onCopyHash} className={MAP_HASH_ROW_CLASS} /></Suspense>}
      </div>}

      {paletteNoticeGroups.map((group, groupIndex) => (
        <div
          key={groupIndex}
          className={`mt-2 rounded p-2 ${
            group.containerTone === "error"
              ? "bg-destructive/25 border-2 border-destructive/50"
              : group.containerTone === "warning"
                ? PREVIEW_WARNING_FRAME_CLASS
                : "bg-primary/10 border-2 border-primary/30"
          }`}
        >
          {group.notices.map((notice, noticeIndex) => (
            <p
              key={`${groupIndex}-${noticeIndex}`}
              className={`text-xs whitespace-pre-wrap ${
                messages.parsing.noticeTone(notice) === "error"
                  ? "text-destructive-text font-medium"
                  : messages.parsing.noticeTone(notice) === "warning"
                    ? "text-warning-text font-medium"
                    : "text-primary font-medium"
              }`}
            >
              {messages.parsing.noticeText(notice, inputColorsPalette, fullInputPalette)}
              {(notice.kind === PaletteNoticeKind.CroppedImage || notice.kind === PaletteNoticeKind.PaddedImage) && <>
                {originalImageDimensions && <ImageSizeActions
                  width={originalImageDimensions.width}
                  height={originalImageDimensions.height}
                  currentMode={notice.kind === PaletteNoticeKind.CroppedImage ? "crop" : "pad"}
                  onResolveInvalidDimensions={onResolveInvalidDimensions}
                />}
              </>}
            </p>
          ))}
          {group.notices.map((notice, noticeIndex) =>
            notice.kind === PaletteNoticeKind.SizeError ? (
              <ImageSizeActions
                key={`${groupIndex}-${noticeIndex}-actions`}
                width={notice.width}
                height={notice.height}
                onResolveInvalidDimensions={onResolveInvalidDimensions}
              />
            ) : null,
          )}
        </div>
      ))}

      <ImageColorNotice
        notices={visiblePaletteNotices.filter(isColorCorrectionNotice)}
        missingBlockCount={imageValid ? missingBlockCount : 0}
        currentPalette={inputColorsPalette}
        inputPaletteEquivalence={inputPaletteEquivalence}
        fullInputPalette={fullInputPalette}
        hasPresetColors={hasPresetColors}
        onResolve={onResolveInvalidColors}
      />
      {imageValid && <>
        {/* Like the crop and color notices above, a substitution made for the user; the support choice shares its place. */}
        {autoPickSupports ? <WarningBanner text={messages.preview.autoSupportsEnabled} tone="warning">
          {" "}<button type="button" className="underline underline-offset-2 hover:text-foreground"
            onClick={() => setAutoPickSupports(false)}>{messages.preview.disableAutoSupports}</button>
        </WarningBanner> : fragileSupportOverrideWarning && <WarningBanner {...fragileSupportOverrideWarning} tone="warning"
          supportChoices={fragileSupportOverrideWarning.supports} onSelectSupport={onSelectSupport}>
          {!fragileSupportOverrideWarning.supports.length && <button type="button" className="block underline underline-offset-2 hover:text-foreground"
            onClick={() => setAutoPickSupports(true)}>{messages.preview.autoPickSupports}</button>}
        </WarningBanner>}
        {noFillerWarning && <WarningBanner {...noFillerWarning} tone={noFillerWarning.blocking ? "error" : "warning"} />}
        {lateFillerWarning && <WarningBanner {...lateFillerWarning} tone="warning" />}
        {vsFillerWarning?.invalid && <WarningBanner {...vsFillerWarning} tone="warning" warningHeadline />}
        {waterSideSupportWarning && <WarningBanner {...waterSideSupportWarning} tone="warning">
          <button type="button" className="block underline underline-offset-2 hover:text-foreground"
            onClick={() => setAutoPickSupports(true)}>{messages.preview.autoPickSupports}</button>
        </WarningBanner>}
        {placementWarnings.filter(w => !w.world).map(warning => <WarningBanner key={`${warning.text}|${warning.detail ?? ""}`} {...warning} tone="warning">
          {warning.suggestSupportModes && <> [{[SupportMode.Fragile, SupportMode.All].map((mode, i) => (
            <Fragment key={mode}>
              {i > 0 && ", "}
              <button type="button" disabled={!(mode === SupportMode.Fragile ? supportModeFix.fragile : supportModeFix.all)}
                className="enabled:underline underline-offset-2 enabled:hover:text-foreground disabled:opacity-50"
                title={messages.supportMode.tooltip(mode)} onClick={() => supportModeFix.select(mode)}>
                {messages.supportMode.optionLabel(mode)}
              </button>
            </Fragment>
          ))}]</>}
        </WarningBanner>)}
        {eyeblossomWarning && <WarningBanner {...eyeblossomWarning} tone="warning" />}
        {placementWarnings.filter(w => w.world).map(warning => <WarningBanner key={warning.kind} {...warning} tone="warning"
          listedChoices={warning.canSelectPodzol ? ["podzol"] : undefined} onSelectSupport={onSelectSupport} />)}
        {suppressNorthSouthWarning && <WarningBanner text={suppressNorthSouthWarning} tone="warning" />}
        {vsFillerWarning && !vsFillerWarning.invalid && <WarningBanner {...vsFillerWarning} tone="notice" />}
        {canGenerate && imageHasWater && usesIceForWater && <WarningBanner text={messages.preview.iceConversionInfo} tone="notice" inactive={!selectionHasWater} />}
        {liftSupportWarning && <WarningBanner {...liftSupportWarning} tone="muted" />}
        {showNorthRowAlignmentInfo && <WarningBanner text={messages.preview.northRowAlignmentInfo} tone="muted" />}
      </>}

      {showUsageInfo && (
        <div className="mt-2 space-y-1">
          {/* Real spaces between the stats, so the row copies as one line. */}
          <div className="text-[11px]">
            <strong className={PREVIEW_STAT_CLASS}>{messages.preview.uniqueColorCount(numUniqueColorShadesForPart)}</strong>{" "}
            {/* A final count of one block per color, and nothing else, adds nothing. */}
            {(materialsPending || materialBreakdown.supports.length + materialBreakdown.fillers.length > 0
              || materialBreakdown.colorBlocks.length !== numUniqueColorShadesForPart) && (
              <strong className={`${PREVIEW_STAT_CLASS} cursor-help`}
                title={materialsPending ? messages.preview.materialCountPending : messages.preview.materialBreakdown(materialBreakdown)}>
                {messages.preview.materialCount(materialCount, materialsPending)}
              </strong>
            )}{" "}
            {(selectedTileIndices.size || tileRows * tileCols) > 1 && (
              <strong className={PREVIEW_STAT_CLASS}>{messages.preview.tileCount(selectedTileIndices.size || tileRows * tileCols)}</strong>
            )}{" "}
            {schematicHeight != null ? (
              <strong className={`${heightTone} ${heightNotes.length ? `cursor-help rounded px-1 ${PREVIEW_WARNING_FRAME_CLASS} ` : ""}whitespace-nowrap`}
                title={heightNotes.join("\n") || undefined}>{messages.preview.schematicHeight(schematicHeight)}</strong>
            ) : suppressStepCount != null && (
              <strong className="text-foreground whitespace-nowrap">{messages.preview.suppressStepCount(suppressStepCount)}</strong>
            )}
          </div>
          {showRangeControls && (
            <div className="flex items-center gap-1 mt-1">
              <button
                className={`text-[10px] px-1.5 py-0.5 rounded border ${colRangeEnabled ? "border-primary bg-primary/15 text-primary font-semibold" : "border-border text-muted-foreground hover:text-foreground"}`}
                onClick={() => setColRangeEnabled(value => !value)}
              >
                {messages.preview.rangeButtonLabel(isStepRangeMode, isRowRangeMode)}
              </button>
              {showWestEastSlopeControls && (
                <button
                  className={`text-[10px] px-1.5 py-0.5 rounded border ${westEastSlopeEnabled ? "border-primary bg-primary/15 text-primary font-semibold" : "border-border text-muted-foreground hover:text-foreground"}`}
                  title={messages.preview.westEastSlopeTooltip}
                  onClick={() => setWestEastSlopeEnabled(value => !value)}
                >
                  {messages.preview.westEastSlopeButton}
                </button>
              )}
            </div>
          )}
          {showRangeControls && colRangeEnabled && (
            <div className="mt-1 border border-border rounded p-1.5 bg-muted/30">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono text-foreground w-6 text-right">{colStart}</span>
                <div
                  className="relative flex-1 h-4 select-none touch-none"
                  onPointerDown={e => {
                    const element = e.currentTarget;
                    element.setPointerCapture(e.pointerId);
                    const rect = element.getBoundingClientRect();
                    const valFromEvent = (event: PointerEvent) => {
                      const pct = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
                      return Math.round(pct * maxRangeIndex);
                    };
                    // The nearer thumb is taken; of two at one value, the one on the side the pointer moves to.
                    let grabStart: boolean | null = null;
                    const update = (next: number) => {
                      const start = colStartRef.current;
                      const end = colEndRef.current;
                      if (grabStart === null) {
                        if (start === end && next === start) return;
                        grabStart = start === end ? next < start : Math.abs(next - start) <= Math.abs(next - end);
                      }
                      if (grabStart) setColStart(Math.min(next, end));
                      else setColEnd(Math.max(next, start));
                    };
                    update(valFromEvent(e.nativeEvent));
                    const onMove = (event: PointerEvent) => update(valFromEvent(event));
                    // Fires after pointerup and pointercancel alike.
                    const onRelease = () => {
                      element.removeEventListener("pointermove", onMove);
                      element.removeEventListener("lostpointercapture", onRelease);
                    };
                    element.addEventListener("pointermove", onMove);
                    element.addEventListener("lostpointercapture", onRelease);
                  }}
                >
                  <div className="absolute top-1/2 -translate-y-1/2 left-0 right-0 h-1 rounded bg-border" />
                  <div
                    className="absolute top-1/2 -translate-y-1/2 h-1 rounded bg-primary"
                    style={{
                      left: `${maxRangeIndex > 0 ? (colStart / maxRangeIndex) * 100 : 0}%`,
                      right: `${100 - (maxRangeIndex > 0 ? (colEnd / maxRangeIndex) * 100 : 0)}%`,
                    }}
                  />
                  {([[colStart, 0, colEnd, setColStart], [colEnd, colStart, maxRangeIndex, setColEnd]] as const).map(([value, min, max, setValue], index) => (
                    <div
                      key={index}
                      role="slider"
                      tabIndex={0}
                      aria-label={messages.preview.rangeButtonLabel(isStepRangeMode, isRowRangeMode)}
                      aria-valuemin={min}
                      aria-valuemax={max}
                      aria-valuenow={value}
                      className="absolute top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-primary border-2 border-primary-foreground -ml-1.5"
                      style={{ left: `${maxRangeIndex > 0 ? (value / maxRangeIndex) * 100 : 0}%` }}
                      onKeyDown={event => {
                        const next = {
                          ArrowLeft: value - 1, ArrowDown: value - 1, ArrowRight: value + 1, ArrowUp: value + 1, Home: min, End: max,
                        }[event.key];
                        if (next === undefined) return;
                        event.preventDefault();
                        setValue(Math.max(min, Math.min(max, next)));
                      }}
                    />
                  ))}
                </div>
                <span className="text-[10px] font-mono text-foreground w-6">{colEnd}</span>
              </div>
            </div>
          )}
          {showWestEastSlopeControls && westEastSlopeEnabled && (
            <div className="mt-1 border border-border rounded p-1.5 bg-muted/30">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px]">
                <label className="inline-flex items-center gap-1" title={messages.preview.westEastSlopeRunTitle}>
                  <span className="font-mono font-semibold text-foreground text-xs w-8 text-center shrink-0">W→E</span>
                  <NumberField
                    min={WEST_EAST_SLOPE_LIMITS.minRun}
                    max={WEST_EAST_SLOPE_LIMITS.maxRun}
                    value={westEastSlopeRun}
                    onCommit={setWestEastSlopeRun}
                    aria-label={messages.preview.westEastSlopeRunTitle}
                    className="bg-input border border-border rounded px-1 h-6 text-foreground text-xs w-12 text-center"
                  />
                </label>
                <label className="inline-flex items-center gap-1" title={messages.preview.westEastSlopeRiseTitle}>
                  <span className="font-mono font-semibold text-foreground text-xs w-5 text-center shrink-0">↑↓</span>
                  <NumberField
                    min={-WEST_EAST_SLOPE_LIMITS.maxRise}
                    max={WEST_EAST_SLOPE_LIMITS.maxRise}
                    value={westEastSlopeRise}
                    onCommit={setWestEastSlopeRise}
                    aria-label={messages.preview.westEastSlopeRiseTitle}
                    className="bg-input border border-border rounded px-1 h-6 text-foreground text-xs w-12 text-center"
                  />
                </label>
              </div>
            </div>
          )}
        </div>
      )}
      {imageData && (canGenerate || joinedExportSettings) && (
        <div className="mt-2 flex flex-wrap items-center justify-start gap-x-1.5 gap-y-2">
          {canGenerate && <button
            type="button"
            onClick={handleConvertAndDownload}
            disabled={converting || busy}
            className="inline-grid whitespace-nowrap text-xs px-3 py-1.5 rounded bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
          >
            {/* Size to every translated label without exposing the sizing text to assistive tools. */}
            {[messages.upload.convertButton(false, false), messages.upload.convertButton(false, true), messages.upload.convertButton(true, false)].map(label => (
              <span key={label} aria-hidden="true" className="invisible [grid-area:1/1]">{label}</span>
            ))}
            <span className="[grid-area:1/1] text-start">{converting ? messages.upload.convertButton(true, false) : generateButtonLabel}</span>
          </button>}
          {canGenerate && showLayerSplitButton && (
            <button
              type="button"
              onClick={handleLayerSplitConvertAndDownload}
              title={messages.upload.convertButtonLayerSplitTitle}
              disabled={converting || busy}
              className="text-xs px-3 py-1.5 rounded bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
            >
              {layerSplitButtonLabel}
            </button>
          )}
          {joinedExportSettings && (
            <div className="flex items-center gap-1.5">
              {canGenerate && <span aria-hidden="true" className="vertical-separator" />}
              <label className="text-xs font-semibold text-accent flex items-center gap-1 cursor-pointer" title={messages.buildMode.joinTilesTooltip}>
                <span>{messages.buildMode.joinTilesLabel}</span>
                <input type="checkbox" className="h-3.5 w-3.5" checked={joinedExportSettings.enabled}
                  disabled={!joinedExportSettings.eligible} onChange={e => joinedExportSettings.setEnabled(e.target.checked)} />
              </label>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
