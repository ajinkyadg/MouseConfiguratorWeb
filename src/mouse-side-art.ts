// Left-side view of the mouse drawn around the side-panel keys, traced from
// Redragon's side-on M908 photo: the top line rising from the nose to the
// hump behind the keypad and dropping to the tail; a glossy top shell above
// the side seam; the wheel and its light ring peeking over the top at the
// front, the DPI light dashes behind it and the rear light strip on the
// hump, all in the profile's lighting colour; the keypad sunk in its
// housing; under it the thumb ledge, its lip rising toward the rear; a desk
// shadow. Black in Play, white in Pro (Redragon sells both). Colours come
// from CSS (.mouse-art rules in public/styles.css). The keypad is larger
// than on the real mouse so the keys can hold their descriptions, so the
// nose and tail run off the edges. Decorative only: aria-hidden.

const SVG_NS = "http://www.w3.org/2000/svg";

// Drawn in a 1000 × 560 box, of which the page shows x 100-900 (the nose
// and tail run off the edges, faded). The side-panel grid takes the same
// aspect ratio, and its padding (in cqi, so 8 units = 1cqi) puts the keys
// inside the keypad housing, which starts at x 150, y 150 and is skewed 3°
// so its rear end sits higher.
const ART = `
<defs>
  <linearGradient id="ma-shell" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" class="ma-shell-hi"/><stop offset="0.5" class="ma-shell-mid"/><stop offset="1" class="ma-shell-lo"/>
  </linearGradient>
  <linearGradient id="ma-top" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" class="ma-top-hi"/><stop offset="1" class="ma-top-lo"/>
  </linearGradient>
  <linearGradient id="ma-shelf" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" class="ma-shelf-hi"/><stop offset="1" class="ma-shelf-lo"/>
  </linearGradient>
  <linearGradient id="ma-well" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" class="ma-well-hi"/><stop offset="1" class="ma-well-lo"/>
  </linearGradient>
  <radialGradient id="ma-sheen" cx="0.68" cy="0.2" r="0.5">
    <stop offset="0" class="ma-sheen"/><stop offset="1" class="ma-sheen" stop-opacity="0"/>
  </radialGradient>
  <filter id="ma-blur" x="-20%" y="-60%" width="140%" height="220%"><feGaussianBlur stdDeviation="10"/></filter>
  <filter id="ma-glow" x="-30%" y="-80%" width="160%" height="260%"><feGaussianBlur stdDeviation="5"/></filter>
</defs>
<ellipse class="ma-floor" cx="500" cy="546" rx="470" ry="11" filter="url(#ma-blur)"/>
<g class="ma-body">
  <circle class="ma-ring-glow" cx="330" cy="92" r="44" filter="url(#ma-glow)"/>
  <circle class="ma-ring" cx="330" cy="92" r="42"/>
  <circle class="ma-wheel" cx="330" cy="92" r="37"/>
  <path class="ma-tread" d="M330 55 v9 M345 58 l-3 8.5 M358 66 l-5.5 7 M315 58 l3 8.5 M302 66 l5.5 7 M367 80 l-8 4 M293 80 l8 4"/>
  <path class="ma-shell" d="M0 536 L0 150 C130 116 300 72 520 40 C650 22 750 18 812 26 C890 36 950 76 1000 128 L1000 536 Z"/>
  <path class="ma-top" d="M0 150 C130 116 300 72 520 40 C650 22 750 18 812 26 C890 36 950 76 1000 128 L1000 170 C950 122 890 86 820 80 C760 74 650 78 520 94 C320 120 140 166 0 200 Z"/>
  <path class="ma-sheen-shape" d="M0 150 C130 116 300 72 520 40 C650 22 750 18 812 26 C890 36 950 76 1000 128 L1000 170 C950 122 890 86 820 80 C760 74 650 78 520 94 C320 120 140 166 0 200 Z"/>
  <path class="ma-seam" d="M0 200 C140 166 320 120 520 94 C650 78 760 74 820 80 C890 86 950 122 1000 170"/>
  <path class="ma-dpi" d="M440 64 l22 -3.5 M478 58 l22 -3 M516 53 l22 -2.5 M554 49 l22 -2"/>
  <path class="ma-led-glow" d="M790 52 C860 60 914 92 948 136" filter="url(#ma-glow)"/>
  <path class="ma-led" d="M790 52 C860 60 914 92 948 136"/>
  <path class="ma-shelf" d="M0 482 C200 474 480 470 740 462 C860 458 940 448 1000 436 L1000 536 L0 536 Z"/>
  <path class="ma-lip" d="M0 482 C200 474 480 470 740 462 C860 458 940 448 1000 436"/>
</g>
<g transform="translate(150 150) skewY(-3)">
  <rect class="ma-bezel" width="700" height="300" rx="40"/>
  <rect class="ma-well" x="8" y="8" width="684" height="284" rx="33"/>
</g>
`;

export function createMouseSideArt(): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", "mouse-art");
  svg.setAttribute("viewBox", "100 0 800 560");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  svg.innerHTML = ART; // a fixed drawing; nothing from user data
  return svg;
}
