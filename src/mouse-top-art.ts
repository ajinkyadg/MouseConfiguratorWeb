// Top-down view of the mouse drawn between the top-button tiles, with a
// leader line from each tile to its button. Front of the mouse at the top.
// Traced from Redragon's M913 and M908 product photos (both share the
// shell): a domed top shell between two side seams; left and right buttons
// split by a raised strip that holds the wheel (with its light ring) and,
// behind it, the two pointed DPI buttons with the DPI LED dashes beside
// them, the strip ending in a point; the fire button on the upper-left
// shoulder; the thumb wing with the side keypad's column tops; two light
// strips at the rear. Colours come from CSS
// (.mouse-top-art rules in public/styles.css) so the drawing follows the
// theme and the profile's lighting colour. Decorative: aria-hidden.
//
// The SVG spans the whole tile grid (800 units wide), so the leader lines
// meet the tiles exactly: the grid is laid out in cqi with the same numbers
// (100cqi = 800 units). Keep TILE_* in step with the .has-top rules.

const SVG_NS = "http://www.w3.org/2000/svg";

export type TopPart = "left" | "right" | "middle" | "fire" | "scroll_up" | "scroll_down" | "dpi_up" | "dpi_down";

export interface TopTile {
  part: TopPart;
  col: "l" | "r"; // tile column: left or right of the drawing
  row: number; // 0 = top
}

// Tile grid, in drawing units: columns 230 wide at each edge, rows 60 tall
// every 80, starting 24 down. (In CSS: 28.75cqi, 7.5cqi, 2.5cqi, 3cqi.)
const TILE_W = 230;
const ROW_TOP = 24;
const ROW_STEP = 80;
const ROW_H = 60;

// The mouse is drawn in a 220 × 330 box and scaled to the panel's height.
const BOX_W = 220;
const BOX_H = 330;

const ANCHOR: Record<TopPart, [number, number]> = {
  left: [82, 82],
  right: [158, 82],
  middle: [115, 50],
  scroll_up: [115, 14],
  scroll_down: [115, 85],
  fire: [44, 68],
  dpi_up: [115, 102],
  dpi_down: [115, 128],
};

// Layers, back to front: side panels (the whole outline, darker), the top
// shell between the two side seams (domed by a gradient), its sheen, the
// thumb wing's keypad housing, the buttons, the raised centre strip that
// runs from the nose to a point behind the DPI buttons (wheel with its
// light ring, DPI buttons, DPI LEDs), and the rear light strips.
const MOUSE = `
<defs>
  <linearGradient id="mt-dome" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0" class="mt-dome-lo"/><stop offset="0.42" class="mt-dome-hi"/><stop offset="1" class="mt-dome-lo"/>
  </linearGradient>
  <radialGradient id="mt-gloss" cx="0.5" cy="0.62" r="0.45">
    <stop offset="0" class="mt-gloss"/><stop offset="1" class="mt-gloss" stop-opacity="0"/>
  </radialGradient>
  <filter id="mt-soft" x="-30%" y="-200%" width="160%" height="500%"><feGaussianBlur stdDeviation="7"/></filter>
  <filter id="mt-glow" x="-100%" y="-50%" width="300%" height="200%"><feGaussianBlur stdDeviation="3"/></filter>
</defs>
<path class="mt-side" d="M60 22 C84 4 146 2 170 18 C190 34 202 70 206 110 C210 150 216 200 216 240 C216 286 196 318 152 328 C122 334 92 332 70 322 C48 312 30 300 20 286 C8 270 2 246 2 222 C2 190 6 160 20 138 C28 124 34 108 34 90 C36 64 44 38 60 22 Z"/>
<path class="mt-thumb" d="M20 138 C28 124 34 108 36 96 C40 150 38 230 50 300 C40 306 28 298 20 286 C8 270 2 246 2 222 C2 190 6 160 20 138 Z"/>
<path class="mt-shell" d="M60 22 C84 4 146 2 170 18 C188 34 194 52 196 70 C204 130 206 210 196 290 C184 312 160 324 130 326 C108 328 84 320 66 300 C54 210 54 130 46 62 C48 46 52 32 60 22 Z"/>
<path class="mt-gloss-shape" d="M60 22 C84 4 146 2 170 18 C188 34 194 52 196 70 C204 130 206 210 196 290 C184 312 160 324 130 326 C108 328 84 320 66 300 C54 210 54 130 46 62 C48 46 52 32 60 22 Z"/>
<path class="mt-seam" d="M46 62 C54 130 54 210 66 300 M196 70 C204 130 206 210 196 290"/>
<path class="mt-housing" d="M24 150 C16 182 14 220 20 258 L38 258 C34 222 34 184 40 152 Z"/>
<g class="mt-keys">
  <path d="M25 156 L39 157 L37.5 178 L22 177 Z"/><path d="M21.5 181 L37 182 L36.5 203 L20 202 Z"/>
  <path d="M20 206 L36.5 207 L36.5 228 L20 227 Z"/><path d="M20 231 L36.5 232 L37 253 L21 252 Z"/>
</g>
<path class="mt-part" data-part="left" d="M62 26 C82 10 98 7 108 6 L106 152 C88 153 70 148 56 138 C56 100 54 60 62 26 Z"/>
<path class="mt-part" data-part="right" d="M122 6 C142 7 160 10 170 20 C186 36 194 70 196 110 C196 122 196 132 194 142 C176 150 152 153 124 152 Z"/>
<path class="mt-spine" d="M106 10 L124 10 L131 150 L115 178 L99 150 Z"/>
<rect class="mt-ring-glow" x="103.5" y="21.5" width="23" height="57" rx="11.5" filter="url(#mt-glow)"/>
<rect class="mt-ring" x="103.5" y="21.5" width="23" height="57" rx="11.5"/>
<g class="mt-part mt-wheel" data-part="middle">
  <rect x="106" y="24" width="18" height="52" rx="9"/>
  <path class="mt-tread" d="M109 33 L115 30 L121 33 M109 41 L115 38 L121 41 M109 49 L115 46 L121 49 M109 57 L115 54 L121 57 M109 65 L115 62 L121 65"/>
</g>
<path class="mt-arrow" data-part="scroll_up" d="M110.5 17 L115 12.5 L119.5 17"/>
<path class="mt-arrow" data-part="scroll_down" d="M111 82.5 L115 86.5 L119 82.5"/>
<path class="mt-part" data-part="dpi_up" d="M107 96 L115 90 L123 96 L123 112 Q123 114 121 114 L109 114 Q107 114 107 112 Z"/>
<path class="mt-part" data-part="dpi_down" d="M107 123 L115 117 L123 123 L123 139 Q123 141 121 141 L109 141 Q107 141 107 139 Z"/>
<path class="mt-dpi-led" d="M93 100 l5 -3 M93 110 l5 -3 M93 120 l5 -3 M93 130 l5 -3"/>
<rect class="mt-part" data-part="fire" x="39" y="50" width="11" height="36" rx="5.5" transform="rotate(-10 44 68)"/>
<path class="mt-led-glow" d="M72 232 C72 252 74 270 78 288 M188 222 C188 244 186 264 182 282" filter="url(#mt-glow)"/>
<path class="mt-led" d="M72 232 C72 252 74 270 78 288 M188 222 C188 244 186 264 182 282"/>
`;

/** Height of the drawing (and of the tile grid) for `rows` rows of tiles. */
export function topArtHeight(rows: number): number {
  return Math.max(300, ROW_TOP + rows * ROW_STEP + 16);
}

export function createMouseTopArt(tiles: TopTile[]): SVGSVGElement {
  const rows = Math.max(...tiles.map((t) => t.row)) + 1;
  const height = topArtHeight(rows);
  const scale = (height - 20) / BOX_H;
  const left = 400 - (BOX_W / 2) * scale;
  const right = 400 + (BOX_W / 2) * scale;
  const top = 10;

  const leaders = tiles.map(({ part, col, row }) => {
    const [ax, ay] = ANCHOR[part];
    const x = left + ax * scale;
    const y = top + ay * scale;
    const ty = ROW_TOP + row * ROW_STEP + ROW_H / 2;
    const tx = col === "l" ? TILE_W + 6 : 800 - TILE_W - 6;
    const ex = col === "l" ? left - 14 : right + 14; // elbow just outside the shell
    return `<path class="mt-leader" data-part="${part}" d="M${tx} ${ty} H${ex.toFixed(1)} L${x.toFixed(1)} ${y.toFixed(1)}"/>` +
      `<circle class="mt-dot" data-part="${part}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4"/>`;
  });

  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", "mouse-art mouse-top-art");
  svg.setAttribute("viewBox", `0 0 800 ${height}`);
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  // A fixed drawing plus numbers computed above; nothing from user data.
  svg.innerHTML =
    `<ellipse class="mt-floor" cx="400" cy="${height - 14}" rx="${(BOX_W * scale) / 2}" ry="9" filter="url(#mt-soft)"/>` +
    `<g transform="translate(${left.toFixed(1)} ${top}) scale(${scale.toFixed(4)})">${MOUSE}</g>` +
    leaders.join("");
  return svg;
}

/** Marks the parts (button, leader line, dot) for `part` as selected or hovered. */
export function markTopPart(svg: SVGSVGElement, part: string, state: "on" | "hot", value: boolean) {
  for (const node of svg.querySelectorAll(`[data-part="${part}"]`)) node.classList.toggle(state, value);
}
