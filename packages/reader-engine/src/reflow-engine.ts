import createReflowModule, { type MainModule } from "../dist/reflow.mjs";
import type { Box } from "./geometry.ts";
import type { PageImage } from "./pdf-file.ts";
import { PositionMap } from "./position-map.ts";
import type { ReflowSettings, Screen } from "./reflow-settings.ts";

export interface ReflowedPage {
  width: number;
  /** Without blank space above or below, so 0 for a blank page. */
  height: number;
  /** RGBA, ready for ImageData. */
  pixels: Uint8ClampedArray<ArrayBuffer>;
  positions: PositionMap;
}

const RGB_CHANNELS = 3;
const LEFT_TO_RIGHT = 0;
// 1 would only break lines that are too long, leaving narrow columns narrow.
const REJOIN_SHORT_LINES = 2;
// k2pdfopt requires a screen height, though a page that scrolls has none.
const HEIGHT_PER_WIDTH = 1.5;

/** How large to render a page before reflowing it. This is KOReader's formula, so font sizes match its own. */
export function sourceZoom(area: Box, settings: ReflowSettings, screen: Screen): number {
  const areaRight = area.x + area.width;
  return (1.5 * settings.fontSize * settings.quality * screen.width) / areaRight;
}

export class ReflowEngine {
  readonly #module: MainModule;

  private constructor(module: MainModule) {
    this.#module = module;
  }

  static async load(): Promise<ReflowEngine> {
    return new ReflowEngine(await createReflowModule());
  }

  reflow(image: PageImage, settings: ReflowSettings, screen: Screen): ReflowedPage {
    const source = { ...image, channels: RGB_CHANNELS };
    const result = this.#module.reflow(source, {
      deviceWidth: screen.width,
      deviceHeight: Math.round(screen.width * HEIGHT_PER_WIDTH),
      deviceDpi: screen.dpi,
      wrap: REJOIN_SHORT_LINES,
      columns: settings.maxColumns,
      justification: settings.justification,
      indent: settings.detectIndent ? 1 : 0,
      straighten: settings.autoStraighten,
      whiteThreshold: settings.whiteThreshold,
      writingDirection: LEFT_TO_RIGHT,
      margin: settings.pageMargin,
      quality: settings.quality,
      // k2pdfopt takes a gamma value, where lower is darker.
      contrast: 1 / settings.contrast,
      defectSize: settings.defectSize,
      lineSpacing: settings.lineSpacing,
      wordSpacing: settings.wordSpacing,
    });
    return {
      width: result.width,
      height: result.height,
      pixels: result.pixels,
      positions: new PositionMap(result.pieces),
    };
  }
}
