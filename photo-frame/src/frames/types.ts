export interface FrameInput {
  /** Main colour as #rrggbb. */
  accent: string;
  /** Aspect ratio (width / height) of the opening; frames with a fixed shape ignore it. */
  ratio: number;
  /** Whether a caption is shown. */
  hasCaption: boolean;
}

export interface CaptionSlot {
  /** Centre of the text line. */
  x: number;
  y: number;
  /** Available width; longer text is scaled down. */
  width: number;
  size: number;
  color: string;
  font: string;
  weight?: number;
  shadow?: string;
}

/** A finished frame. All measurements are units of its own drawing area. */
export interface FrameArt {
  width: number;
  height: number;
  /** Area filled by the photo. */
  photo: { x: number; y: number; w: number; h: number };
  /** Shape the photo is clipped to. */
  clip: string;
  /** Outline of the whole frame, for mouse clicks. */
  outline: string;
  /** Outline for the drop shadow, if it differs from the frame. */
  shadow?: string;
  /** SVG below the photo. */
  back?: string;
  /** SVG above the photo. */
  front: string;
  /** Moving parts above the frame (real DOM, so CSS animations run). */
  live?: string;
  /** Lets the front flicker subtly (neon). */
  flicker?: boolean;
  caption: CaptionSlot;
}

export interface FrameDesign {
  id: string;
  name: string;
  /** heart: heart-shaped; romantic: rectangular with hearts and love motifs; own: the user's image file. */
  kind: "heart" | "romantic" | "classic" | "own";
  accent: string;
  draw(input: FrameInput): FrameArt;
}

export const HAND = '"Segoe Print","Ink Free","Bradley Hand",cursive';
export const SCRIPT = '"Segoe Script","Gabriola","Brush Script MT",cursive';
export const SERIF = '"Sitka Display","Constantia",Georgia,serif';
export const SANS = '"Segoe UI Variable","Segoe UI",system-ui,sans-serif';
