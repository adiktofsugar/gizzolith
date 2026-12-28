/** Names and units follow KOReader's PDF settings. The defaults suit one long scroll. */
export interface ReflowSettings {
  fontSize: number;
  /** Inches. */
  pageMargin: number;
  lineSpacing: number;
  /** Negative values are relative to the original gap. */
  wordSpacing: number;
  maxColumns: number;
  /** -1 keeps the original, 0 left, 1 center, 2 right, 3 full. */
  justification: number;
  /** Higher is darker. */
  contrast: number;
  /** Anything lighter becomes white; 255 turns this off. */
  whiteThreshold: number;
  detectIndent: boolean;
  /** Largest tilt to correct, in degrees; 0 turns this off. */
  autoStraighten: number;
  /** Specks up to this many points wide are ignored. */
  defectSize: number;
  quality: number;
}

export const DEFAULT_REFLOW_SETTINGS: ReflowSettings = {
  fontSize: 1,
  pageMargin: 0,
  lineSpacing: 1.2,
  wordSpacing: -0.2,
  maxColumns: 2,
  justification: 0,
  contrast: 1,
  whiteThreshold: 255,
  detectIndent: true,
  autoStraighten: 0,
  defectSize: 1,
  quality: 1,
};

export interface Screen {
  /** Physical pixels. */
  width: number;
  dpi: number;
}
