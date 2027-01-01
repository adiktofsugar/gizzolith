import "@fontsource/abril-fatface/400.css";
import "@fontsource/bitter/800.css";
import "@fontsource/old-standard-tt/700.css";
import "@fontsource/oswald/600.css";
import "@fontsource/playfair-display/900.css";

export interface HeadlineFace {
  fontFamily: string;
  fontWeight: number;
}

const FACES: HeadlineFace[] = [
  { fontFamily: '"Playfair Display", Georgia, serif', fontWeight: 900 },
  { fontFamily: '"Oswald", Impact, sans-serif', fontWeight: 600 },
  { fontFamily: '"Old Standard TT", Georgia, serif', fontWeight: 700 },
  { fontFamily: '"Abril Fatface", Georgia, serif', fontWeight: 400 },
  { fontFamily: '"Bitter", Georgia, serif', fontWeight: 800 },
];

/** Always the same for a post, and different for posts that arrived one after another. */
export function pickHeadlineFace(postId: number): HeadlineFace {
  return FACES[postId % FACES.length]!;
}
