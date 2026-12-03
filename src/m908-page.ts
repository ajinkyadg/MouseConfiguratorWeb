// Wires the M908 configurator page (m908.html) to the M908 protocol
// modules. Confirmed on a real M908 by the owner (2026-10-13) — see docs/protocol-notes/m908.md.
import type { TopTile } from "./mouse-top-art";
import { offerDesktopHandoff } from "./unsupported-browser";
import { initDropdowns } from "./dropdowns";
import { initRangeSliders, syncRangeSliders } from "./range-slider";
import {
  closeDevice,
  findM908ConfigDevice,
  openDevice,
  readM908Row,
  requestM908,
  sendM908Rows,
} from "./core/m908-transport";
import { buildM908LargeReadPlan, buildM908ReadPlan, decodeM908Memory, storeM908Reply, type M908Memory, type M908ReadRequest } from "./profiles/m908-read";
import { describeCollections } from "./core/hid-transport";
import {
  buildM908ApplySequence,
  M908_KNOWN_DPI_VALUES,
  m908DpiSupported,
  m908ProfileKey,
  m908StartStage,
  type M908LightMode,
  type M908ProfileIndex,
  type M908ProfileSettings,
} from "./profiles/m908";
import { m908ActionSupported, type M908ButtonName } from "./profiles/m908-buttons";
import { M908_BUILT_IN_PRESETS, M908_NEUTRAL_PROFILE } from "./profiles/m908-presets";
import {
  copyM908Slot,
  defaultM908ProfileSet,
  isM908ProfileIndex,
  loadM908ProfileSet,
  M908_PROFILE_COUNT,
  parseM908ProfileSet,
  saveM908ProfileSet,
  serializeM908ProfileSet,
  type KeyValueStorage,
  type M908ProfileSet,
} from "./profiles/m908-profile-store";
import { detectDesktopOS, isDesktopLinux, isOpenRefusedError, isWebHidAvailable, LINUX_OPEN_BLOCK_EXPLANATION, WEBHID_UNAVAILABLE_MESSAGE } from "./core/platform";
import { buildShareUrl, readM908Share } from "./profiles/share-link";
import { m908ProfileSwatch } from "./profiles/m908-swatch";
import { setSideInk } from "./side-ink";
import { clearShareFragment, copyShareLink } from "./share-ui";
import { comboKeys, formatCombo, modifierLabel, shortcutName, type ShortcutOS } from "./profiles/shortcut-names";
import { createButtonEditor, type ActionDescription } from "./button-editor";
import { comboKeyGroups } from "./profiles/key-combo-keys";
import { ACTION_CATEGORIES, type ActionCategory } from "./profiles/m913-action-catalog";

const statusEl = document.querySelector<HTMLParagraphElement>("#status")!;
const logEl = document.querySelector<HTMLDivElement>("#log")!;
const connectBtn = document.querySelector<HTMLButtonElement>("#connect")!;
const applyBtn = document.querySelector<HTMLButtonElement>("#apply")!;
const presetSelectEl = document.querySelector<HTMLSelectElement>("#preset-select")!;
const dpiRowsEl = document.querySelector<HTMLDivElement>("#dpi-rows")!;
const ledModeEl = document.querySelector<HTMLSelectElement>("#led-mode")!;
const ledColorEl = document.querySelector<HTMLInputElement>("#led-color")!;
const ledBrightnessEl = document.querySelector<HTMLInputElement>("#led-brightness")!;
const ledSpeedEl = document.querySelector<HTMLInputElement>("#led-speed")!;
const reportRateButtonsEl = document.querySelector<HTMLDivElement>("#report-rate-buttons")!;
const scrollSpeedEl = document.querySelector<HTMLInputElement>("#scroll-speed")!;
const buttonEditorEl = document.querySelector<HTMLDivElement>("#button-editor")!;
const showActionReferenceBtn = document.querySelector<HTMLButtonElement>("#show-action-reference")!;
const actionReferenceEl = document.querySelector<HTMLDivElement>("#action-reference")!;
const slotButtonsEl = document.querySelector<HTMLDivElement>("#slot-buttons")!;
const editingSlotEl = document.querySelector<HTMLParagraphElement>("#editing-slot")!;
const activeProfileEl = document.querySelector<HTMLSelectElement>("#active-profile")!;
const copyTargetEl = document.querySelector<HTMLSelectElement>("#copy-target")!;
const copySlotBtn = document.querySelector<HTMLButtonElement>("#copy-slot")!;
const exportSetBtn = document.querySelector<HTMLButtonElement>("#export-set")!;
const shareProfileBtn = document.querySelector<HTMLButtonElement>("#share-profile")!;
const readMouseBtn = document.querySelector<HTMLButtonElement>("#read-from-mouse")!;
const importSetBtn = document.querySelector<HTMLButtonElement>("#import-set")!;
const importSetInput = document.querySelector<HTMLInputElement>("#import-set-input")!;

const REPORT_RATES = [125, 250, 500, 1000];
const LIGHT_MODES: { value: M908LightMode; label: string }[] = [
  { value: "off", label: "Off" },
  { value: "static", label: "Static" },
  { value: "breathing", label: "Breathing" },
  { value: "breathing_rainbow", label: "Breathing Rainbow" },
  { value: "rainbow", label: "Rainbow" },
  { value: "wave", label: "Wave" },
  { value: "flashing", label: "Flashing" },
  { value: "alternating", label: "Alternating" },
  { value: "reactive", label: "Reactive" },
  { value: "reactive_button", label: "Reactive (Button)" },
  { value: "random", label: "Random" },
];

function log(msg: string) {
  const time = new Date().toLocaleTimeString();
  logEl.textContent = `[${time}] ${msg}\n${logEl.textContent}`;
}

let device: HIDDevice | null = null;

// --- Five-slot profile state ---
// Every Apply writes all five onboard profiles (see buildM908ApplySequence),
// so the page holds all five. `profile` always points at the slot being
// edited — it's an alias into `profileSet.profiles`, not a copy, so the
// existing section handlers edit the right slot by mutating it.

// localStorage can be absent or throw (private windows, blocked site
// data); the page keeps working in memory without it.
function getStorage(): KeyValueStorage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
const storage = getStorage();

let profileSet: M908ProfileSet = loadM908ProfileSet(storage) ?? defaultM908ProfileSet();
let editingSlot: M908ProfileIndex = profileSet.activeProfile;
let profile: M908ProfileSettings = profileSet.profiles[editingSlot];

let storageWarned = false;
// One-line summary on the collapsed "Sensor, lighting & preset" drawer.
function renderSettingsSummary() {
  syncPresetSelect();
  const el = document.querySelector<HTMLSpanElement>("#settings-summary");
  if (!el) return;
  const dpi = profile.dpiValues.filter((_, i) => profile.dpiEnabled[i]).join(" · ");
  el.textContent = `DPI ${dpi || "—"}  |  LED ${profile.lightMode.replace(/_/g, " ")}  |  ${profile.reportRateHz} Hz  |  Scroll ${profile.scrollSpeed}`;
}

// Side-panel actions take the edited profile's lighting colour.
function syncSideInk() {
  setSideInk(buttonEditorEl, m908ProfileSwatch(profile).kind === "solid" ? profile.color : null);
}

function persist() {
  renderSettingsSummary();
  syncSlotControls();
  syncSideInk();
  if (saveM908ProfileSet(storage, profileSet) || storageWarned) return;
  storageWarned = true;
  log("Couldn't save your profiles in this browser (storage unavailable) — use Export to keep a copy.");
}

// Set once the user has OK'd the first full five-profile write this page load.
let fullWriteConfirmed = false;

const applyHintEl = document.querySelector<HTMLParagraphElement>("#apply-hint")!;
const APPLY_HINT = applyHintEl.textContent ?? "";

function setConnected(connected: boolean) {
  applyBtn.disabled = !connected;
  readMouseBtn.disabled = !connected;
  // Disabling the focused Connect button would drop keyboard focus to
  // <body>; hand it to Apply first, which is the next step anyway.
  if (connected && document.activeElement === connectBtn) applyBtn.focus();
  connectBtn.disabled = connected;
  applyHintEl.textContent = connected ? APPLY_HINT : "Connect your mouse (top of page) to enable Apply.";
  applyBtn.title = applyHintEl.textContent; // the hint line is a tooltip
  readMouseBtn.title = connected
    ? "Load the five profiles stored on the mouse into this page"
    : "Connect your mouse (top of page) to read its profiles";
}

// Short outcome for screen readers and anyone scrolled away from the log.
// Edit confirmations ("Side 1 set to Copy") go to a screen-reader-only
// live region, so the visible #status keeps showing the connection state.
const editLiveEl = document.createElement("p");
editLiveEl.className = "visually-hidden";
editLiveEl.setAttribute("role", "status");
document.body.append(editLiveEl);
function say(message: string) {
  editLiveEl.textContent = message;
}

// The drawer opens below the fold on shorter screens; bring it into view.
document.querySelector<HTMLDetailsElement>("#settings-drawer")?.addEventListener("toggle", (event) => {
  const drawer = event.currentTarget as HTMLDetailsElement;
  if (!drawer.open) return;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  drawer.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
});

function announce(message: string, tone: "warning" | "" = "") {
  // The device log is collapsed by default; open it when something needs attention.
  if (tone === "warning") document.querySelector<HTMLDetailsElement>(".log-drawer")?.setAttribute("open", "");
  statusEl.textContent = message;
  statusEl.classList.remove("connected");
  statusEl.classList.toggle("warning", tone === "warning");
}

// --- Rendering ---

function renderPresetOptions() {
  for (const preset of M908_BUILT_IN_PRESETS) {
    const opt = document.createElement("option");
    opt.value = preset.id;
    opt.textContent = preset.name;
    presetSelectEl.append(opt);
  }
  const blank = document.createElement("option");
  blank.value = BLANK_PRESET;
  blank.textContent = "Blank profile";
  presetSelectEl.append(blank);
}

const BLANK_PRESET = "__blank__";

// Key order in buttonActions changes as buttons are edited, so compare
// profiles by a canonical form.
const profileKey = m908ProfileKey;
const PRESET_KEYS: (readonly [string, string])[] = [
  ...M908_BUILT_IN_PRESETS.map((preset) => [preset.id, profileKey(preset.profile)] as const),
  [BLANK_PRESET, profileKey(M908_NEUTRAL_PROFILE)],
];

// The picker shows which preset the profile being edited currently matches
// ("Custom" once anything has been changed), rather than snapping back.
function syncPresetSelect() {
  const key = profileKey(profile);
  presetSelectEl.value = PRESET_KEYS.find(([, k]) => k === key)?.[0] ?? "";
}

function renderLedModeOptions() {
  for (const mode of LIGHT_MODES) {
    const opt = document.createElement("option");
    opt.value = mode.value;
    opt.textContent = mode.label;
    ledModeEl.append(opt);
  }
}

function renderReportRateButtons() {
  reportRateButtonsEl.replaceChildren();
  for (const hz of REPORT_RATES) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = `${hz} Hz`;
    btn.dataset.hz = String(hz);
    btn.addEventListener("click", () => {
      profile.reportRateHz = hz;
      syncReportRateButtons();
      persist();
    });
    reportRateButtonsEl.append(btn);
  }
  syncReportRateButtons();
}

// Updates selection in place — rebuilding the buttons on every click
// would destroy the focused one and drop keyboard focus to <body>.
function syncReportRateButtons() {
  for (const btn of reportRateButtonsEl.querySelectorAll<HTMLButtonElement>("button")) {
    const selected = Number(btn.dataset.hz) === profile.reportRateHz;
    btn.classList.toggle("active", selected);
    btn.setAttribute("aria-pressed", String(selected));
  }
}

function renderDpiRows() {
  dpiRowsEl.replaceChildren();
  for (let i = 0; i < 5; i++) {
    const row = document.createElement("div");
    row.className = "row";

    const label = document.createElement("label");
    label.textContent = `Stage ${i + 1}`;

    const enabledCheckbox = document.createElement("input");
    enabledCheckbox.type = "checkbox";
    enabledCheckbox.checked = profile.dpiEnabled[i];
    enabledCheckbox.setAttribute("aria-label", `Enable stage ${i + 1}`);
    enabledCheckbox.addEventListener("change", () => {
      profile.dpiEnabled[i] = enabledCheckbox.checked;
      persist();
    });

    const select = document.createElement("select");
    select.setAttribute("aria-label", `Stage ${i + 1} DPI`);
    for (const dpi of M908_KNOWN_DPI_VALUES) {
      const opt = document.createElement("option");
      opt.value = String(dpi);
      opt.textContent = String(dpi);
      if (dpi === profile.dpiValues[i]) opt.selected = true;
      select.append(opt);
    }
    select.addEventListener("change", () => {
      const value = Number(select.value);
      if (m908DpiSupported(value)) profile.dpiValues[i] = value;
      persist();
    });

    const start = document.createElement("input");
    start.type = "radio";
    start.name = "dpi-start-stage";
    start.className = "dpi-start";
    start.setAttribute("aria-label", `Start on stage ${i + 1}`);
    start.title = "The profile starts on this stage when you switch to it";
    start.addEventListener("change", () => {
      if (!start.checked) return;
      profile.dpiStartStage = i;
      persist();
      syncDpiStartRadios();
    });
    enabledCheckbox.addEventListener("change", syncDpiStartRadios);

    row.append(label, enabledCheckbox, select, start);
    dpiRowsEl.append(row);
  }
  syncDpiStartRadios();
}

// The starting stage must be an enabled one; a disabled choice falls back
// to the first enabled stage, the same rule the write uses.
function syncDpiStartRadios() {
  const startsOn = m908StartStage(profile);
  dpiRowsEl.querySelectorAll<HTMLInputElement>("input.dpi-start").forEach((radio, i) => {
    radio.disabled = !profile.dpiEnabled[i];
    radio.checked = i === startsOn;
  });
}

// --- Buttons ---------------------------------------------------------------
//
// Same keypad grid + editor panel as the M913 page (src/button-editor.ts),
// with the M908's own action vocabulary: its special actions plus the OS
// shortcut lists, filtered to what the M908 parser accepts.

const NAMING_OS: ShortcutOS = (() => {
  const os = detectDesktopOS();
  return os === "unknown" ? "windows" : os;
})();

const named = (label: string, value: string) => ({ label, value });
const M908_CATEGORIES: ActionCategory[] = [
  {
    name: "Clicks",
    actions: [
      named("Left click", "left"), named("Right click", "right"), named("Middle click", "middle"),
      named("Forward", "forward"), named("Back", "backward"), named("Do nothing", "none"),
    ],
  },
  {
    name: "DPI, Profile & Wheel",
    actions: [
      named("DPI up", "dpi+"), named("DPI down", "dpi-"), named("DPI cycle", "dpi-cycle"),
      named("Next profile", "profile+"), named("Previous profile", "profile-"), named("Cycle profiles", "profile_switch"),
      named("Polling rate up", "report_rate+"), named("Polling rate down", "report_rate-"),
      named("DPI light on/off", "dpi_led_toggle"), named("Next lighting mode", "led_mode_switch"),
      named("Scroll up", "scroll_up"), named("Scroll down", "scroll_down"),
    ],
  },
  {
    name: "Media",
    actions: [
      named("Play / pause", "media_play"), named("Stop media", "media_stop"),
      named("Previous track", "media_previous"), named("Next track", "media_next"),
      named("Volume up", "media_volume_up"), named("Volume down", "media_volume_down"), named("Mute", "media_mute"),
    ],
  },
  ...ACTION_CATEGORIES.filter((c) => c.name.endsWith("Shortcuts")).map((c) => ({
    name: c.name,
    actions: c.actions.filter((a) => m908ActionSupported(a.value)),
  })),
];

function describeAction(value: string): ActionDescription {
  const name = shortcutName(value, NAMING_OS);
  if (name) return { name, keys: comboKeys(value, NAMING_OS) };
  for (const category of M908_CATEGORIES) {
    const action = category.actions.find((a) => a.value === value);
    if (action && (!action.os || action.os === NAMING_OS)) return { name: action.label, keys: action.os ? comboKeys(value, action.os) : [] };
  }
  const macro = /^macro(\d+)/.exec(value);
  if (macro) return { name: `Macro ${macro[1]}`, keys: [] };
  if (value.startsWith("fire:")) return { name: "Rapid fire", keys: [] };
  // Keyboard combos are named by their keys; anything else (raw codes)
  // shows as typed.
  if (/^(ctrl|alt|super|shift)(\+(ctrl|alt|super|shift))*$/.test(value)) return { name: `Hold ${formatCombo(value, NAMING_OS)}`, keys: [] };
  // Keyboard keys/combos (anything the parser also accepts after a modifier)
  // are named by their keys: "Tab", "⌃⇧K".
  const isKey = /^[a-z0-9_]+(\+[a-z0-9_]+)*$/.test(value) && m908ActionSupported(value.includes("+") ? value : `ctrl+${value}`);
  return { name: isKey ? formatCombo(value, NAMING_OS) : value, keys: [] };
}

function tileLabel(name: M908ButtonName): { short: string; full: string; group: string } {
  const side = /^button_(\d+)$/.exec(name);
  if (side) return { short: `Side ${side[1]}`, full: `Side button ${side[1]}`, group: "side" };
  const labels: Record<string, [string, string, string]> = {
    button_left: ["Left", "Left click", "clicks"], button_right: ["Right", "Right click", "clicks"],
    button_middle: ["Middle", "Middle click", "clicks"], button_fire: ["Fire", "Fire button", "clicks"],
    button_dpi_up: ["DPI +", "DPI up button", "clicks"], button_dpi_down: ["DPI −", "DPI down button", "clicks"],
    scroll_up: ["Scroll ↑", "Wheel scroll up", "clicks"], scroll_down: ["Scroll ↓", "Wheel scroll down", "clicks"],
  };
  const [short, full, group] = labels[name]!;
  return { short, full, group };
}

// Where the top buttons sit around the drawn top view (src/mouse-top-art.ts):
// clicks and DPI on the left, the wheel's actions on the right.
const M908_TOP: Partial<Record<M908ButtonName, TopTile>> = {
  button_left: { part: "left", col: "l", row: 0 },
  button_fire: { part: "fire", col: "l", row: 1 },
  button_dpi_up: { part: "dpi_up", col: "l", row: 2 },
  button_dpi_down: { part: "dpi_down", col: "l", row: 3 },
  button_right: { part: "right", col: "r", row: 0 },
  button_middle: { part: "middle", col: "r", row: 1 },
  scroll_up: { part: "scroll_up", col: "r", row: 2 },
  scroll_down: { part: "scroll_down", col: "r", row: 3 },
};

const TILE_ORDER: M908ButtonName[] = [
  "button_left", "button_right", "button_middle", "button_fire",
  "button_dpi_up", "button_dpi_down", "scroll_up", "scroll_down",
  "button_1", "button_2", "button_3", "button_4", "button_5", "button_6",
  "button_7", "button_8", "button_9", "button_10", "button_11", "button_12",
];

const buttonEditor = createButtonEditor({
  root: buttonEditorEl,
  groups: [
    { id: "clicks", label: "Top buttons" },
    { id: "side", label: "Side panel" },
  ],
  slots: TILE_ORDER.map((id) => {
    const label = tileLabel(id);
    return { id, ...label, tag: label.short.replace(/^Side /, ""), top: M908_TOP[id] };
  }),
  categories: M908_CATEGORIES,
  getValue: (id) => profile.buttonActions[id as M908ButtonName] ?? "",
  setValue: (id, value) => {
    if (value) profile.buttonActions[id as M908ButtonName] = value;
    else delete profile.buttonActions[id as M908ButtonName];
    persist();
  },
  isChanged: () => false, // the M908's five profiles save automatically
  validate: (value) => {
    if (m908ActionSupported(value)) return null;
    return `"${value}" isn't an action the M908 understands.`;
  },
  describe: describeAction,
  categoryKeys: (value, category) => {
    const os = category.actions.find((a) => a.value === value)?.os;
    return os ? comboKeys(value, os) : [];
  },
  announce: (message) => say(message),
  customPlaceholder: "e.g. ctrl+c, fire:a:5:10, macro3",
  modifierLabel: (mod) => modifierLabel(mod, NAMING_OS),
  comboKeyGroups: comboKeyGroups((key) => m908ActionSupported(`ctrl+${key}`)),
  customExtras: [...document.querySelectorAll<HTMLElement>("#show-action-reference, #action-reference")],
});

function renderLedControls() {
  ledModeEl.value = profile.lightMode;
  const [r, g, b] = profile.color;
  ledColorEl.value = `#${[r, g, b].map((c) => c.toString(16).padStart(2, "0")).join("")}`;
  ledBrightnessEl.value = String(profile.brightness);
  ledSpeedEl.value = String(profile.speed);
  syncRangeSliders();
}

// Slot switcher buttons are built once and then updated in place (same
// reason as syncReportRateButtons: rebuilding would drop keyboard focus).
function renderSlotControls() {
  slotButtonsEl.replaceChildren();
  activeProfileEl.replaceChildren();
  for (let i = 0; i < M908_PROFILE_COUNT; i++) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.dataset.slot = String(i);
    btn.addEventListener("click", () => selectSlot(i as M908ProfileIndex));
    slotButtonsEl.append(btn);

    const opt = document.createElement("option");
    opt.value = String(i);
    opt.textContent = `Profile ${i + 1}`;
    activeProfileEl.append(opt);
  }
  syncSlotControls();
}

function syncSlotControls() {
  for (const btn of slotButtonsEl.querySelectorAll<HTMLButtonElement>("button")) {
    const i = Number(btn.dataset.slot);
    const selected = i === editingSlot;
    btn.classList.toggle("active", selected);
    btn.setAttribute("aria-pressed", String(selected));
    const slotProfile = profileSet.profiles[i];
    const swatch = m908ProfileSwatch(slotProfile);
    const lighting = `${LIGHT_MODES.find((m) => m.value === slotProfile.lightMode)?.label ?? slotProfile.lightMode} lighting`;
    const dot = document.createElement("span");
    dot.className = `slot-swatch ${swatch.kind}`;
    dot.setAttribute("aria-hidden", "true");
    if (swatch.kind === "solid") dot.style.background = swatch.hex;
    btn.replaceChildren(dot, String(i + 1)); // the toolbar label says "Profile"
    btn.setAttribute("aria-label", `Profile ${i + 1}, ${lighting}`);
    if (i === profileSet.activeProfile) {
      const mark = document.createElement("span");
      mark.className = "slot-active-mark";
      mark.setAttribute("aria-hidden", "true");
      const srText = document.createElement("span");
      srText.className = "visually-hidden";
      srText.textContent = " (active on mouse)";
      btn.append(mark, srText);
      btn.setAttribute("aria-label", `Profile ${i + 1}, ${lighting} (active on mouse)`);
      btn.title = `${lighting} · active on the mouse after Apply`;
    } else {
      btn.title = lighting;
    }
  }
  activeProfileEl.value = String(profileSet.activeProfile);
  editingSlotEl.textContent = `Editing profile ${editingSlot + 1} of ${M908_PROFILE_COUNT}.`;

  // Copy targets: every slot except the one being edited.
  const previousTarget = copyTargetEl.value;
  copyTargetEl.replaceChildren();
  for (let i = 0; i < M908_PROFILE_COUNT; i++) {
    if (i === editingSlot) continue;
    const opt = document.createElement("option");
    opt.value = String(i);
    opt.textContent = `Profile ${i + 1}`;
    copyTargetEl.append(opt);
  }
  if (previousTarget && Number(previousTarget) !== editingSlot) copyTargetEl.value = previousTarget;
}

function selectSlot(slot: M908ProfileIndex) {
  if (slot === editingSlot) return;
  editingSlot = slot;
  profile = profileSet.profiles[slot];
  renderAll();
  syncSlotControls();
}

function renderAll() {
  syncSideInk();
  renderDpiRows();
  renderLedControls();
  renderReportRateButtons();
  scrollSpeedEl.value = String(profile.scrollSpeed);
  buttonEditor.refresh();
  renderSettingsSummary();
}

function buildActionReferenceText(): string {
  return [
    "Plain key: c   (or any letter/digit/named key, e.g. 'enter', 'space', 'arrow_left')",
    "With modifiers: ctrl+c, ctrl+shift+c, super+space",
    "Special actions: left, right, middle, dpi-cycle, dpi+, dpi-, scroll_up, scroll_down,",
    "  profile_switch, profile+, profile-, report_rate+, report_rate-, media_play,",
    "  media_next, compatibility_copy, compatibility_paste, compatibility_switch_window,",
    "  compatibility_show_desktop, and more (see redragon-family-keycodes.json).",
    "Fire (repeated keypress): fire:<key>:<repeats>:<delay>   e.g. fire:mouse_left:3:0",
    "Snipe (hold to change DPI): snipe:<dpi>   only 200-1100 in 100-steps documented",
    "Macro reference: macro1 .. macro15, macro3:5 (5 repeats), macro1:until, macro1:while",
    "Raw bytes: 0xNNNNNNNN",
  ].join("\n");
}

// --- Presets ---

presetSelectEl.addEventListener("change", () => {
  const preset = M908_BUILT_IN_PRESETS.find((p) => p.id === presetSelectEl.value);
  if (!preset && presetSelectEl.value !== BLANK_PRESET) {
    syncPresetSelect(); // "Custom" isn't something to load
    return;
  }
  profile = structuredClone(preset ? preset.profile : M908_NEUTRAL_PROFILE);
  profileSet.profiles[editingSlot] = profile;
  renderAll();
  persist();
  log(
    preset
      ? `Loaded preset "${preset.name}" into profile ${editingSlot + 1}.`
      : `Reset profile ${editingSlot + 1} to a neutral profile.`
  );
});

ledModeEl.addEventListener("change", () => {
  profile.lightMode = ledModeEl.value as M908LightMode;
  persist();
});
ledColorEl.addEventListener("input", () => {
  const hex = ledColorEl.value.replace("#", "");
  profile.color = [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)];
  persist();
});
ledBrightnessEl.addEventListener("input", () => {
  profile.brightness = Number(ledBrightnessEl.value);
  persist();
});
ledSpeedEl.addEventListener("input", () => {
  profile.speed = Number(ledSpeedEl.value);
  persist();
});
scrollSpeedEl.addEventListener("input", () => {
  profile.scrollSpeed = Math.max(0, Math.min(255, Number(scrollSpeedEl.value) || 0));
  persist();
});

// --- Slot tools ---

activeProfileEl.addEventListener("change", () => {
  const index = Number(activeProfileEl.value);
  if (!isM908ProfileIndex(index)) return;
  profileSet.activeProfile = index;
  syncSlotControls();
  persist();
});

copySlotBtn.addEventListener("click", () => {
  const target = Number(copyTargetEl.value);
  if (!isM908ProfileIndex(target) || target === editingSlot) return;
  if (!confirm(`Replace profile ${target + 1} with a copy of profile ${editingSlot + 1}?`)) return;
  profileSet = copyM908Slot(profileSet, editingSlot, target);
  profile = profileSet.profiles[editingSlot];
  persist();
  log(`Copied profile ${editingSlot + 1} to profile ${target + 1}.`);
  say(`Copied profile ${editingSlot + 1} to profile ${target + 1}.`);
});

exportSetBtn.addEventListener("click", () => {
  const blob = new Blob([serializeM908ProfileSet(profileSet)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "m908-profiles.json";
  a.click();
  URL.revokeObjectURL(url);
  log("Exported all five profiles to m908-profiles.json.");
});

shareProfileBtn.addEventListener("click", async () => {
  const url = buildShareUrl(location.href, "m908", `M908 profile ${editingSlot + 1}`, profile);
  const copied = await copyShareLink(url);
  const message = copied
    ? `Share link for profile ${editingSlot + 1} copied — anyone who opens it gets this profile.`
    : `Share link for profile ${editingSlot + 1} is ready to copy.`;
  log(message);
  announce(message);
});

// A share link carries one profile in the URL fragment. Offer it for the
// slot being edited; nothing reaches the mouse until Apply.
function openSharedProfile() {
  const shared = readM908Share(location.hash);
  if (shared.kind === "none") return;
  clearShareFragment();
  if (shared.kind === "invalid") {
    log("That share link is damaged or incomplete — nothing was loaded.");
    announce("That share link is damaged or incomplete — nothing was loaded.", "warning");
    return;
  }
  if (shared.kind === "wrong-mouse") {
    log("That share link is for a different mouse — nothing was loaded.");
    announce("That share link is for a different mouse — nothing was loaded.", "warning");
    return;
  }
  const slot = editingSlot + 1;
  const ok = confirm(
    `Load the shared profile "${shared.name}" into profile ${slot}?\n\n` +
      `It replaces what profile ${slot} holds on this page. Nothing is sent to the mouse until you press Apply.`
  );
  if (!ok) {
    log("Shared profile not loaded.");
    return;
  }
  profile = shared.profile;
  profileSet.profiles[editingSlot] = profile;
  renderAll();
  persist();
  log(`Loaded shared profile "${shared.name}" into profile ${slot}. Review it, then press Apply to write it to the mouse.`);
  announce(`Shared profile "${shared.name}" loaded into profile ${slot}. Review it before you apply.`);
}
window.addEventListener("hashchange", openSharedProfile);

importSetBtn.addEventListener("click", () => importSetInput.click());

importSetInput.addEventListener("change", async () => {
  const file = importSetInput.files?.[0];
  importSetInput.value = ""; // allow re-importing the same file later
  if (!file) return;
  const imported = parseM908ProfileSet(await file.text());
  if (!imported) {
    log(`Import failed: "${file.name}" isn't an M908 five-profile export.`);
    announce(`Import failed: "${file.name}" isn't an M908 five-profile export.`, "warning");
    return;
  }
  profileSet = imported;
  profile = profileSet.profiles[editingSlot];
  renderAll();
  syncSlotControls();
  persist();
  log(`Imported five profiles from "${file.name}" (active: profile ${profileSet.activeProfile + 1}).`);
  say(`Imported five profiles from "${file.name}".`);
});

showActionReferenceBtn.addEventListener("click", () => {
  const isOpen = actionReferenceEl.classList.toggle("open");
  showActionReferenceBtn.setAttribute("aria-expanded", String(isOpen));
  actionReferenceEl.textContent = isOpen ? buildActionReferenceText() : "";
});

// --- Connect ---

// Linux: shown when the browser can't open the mouse, which a udev rule
// fixes (see isOpenRefusedError). The tip links the setup guide.
function revealLinuxTip() {
  const tip = document.querySelector<HTMLParagraphElement>("#linux-tip");
  if (tip) tip.hidden = false;
  log(LINUX_OPEN_BLOCK_EXPLANATION);
}


connectBtn.addEventListener("click", async () => {
  try {
    const devices = await requestM908();
    const configDevice = findM908ConfigDevice(devices);
    if (!configDevice) {
      log("Connect failed: none of the granted collections expose the config feature report.");
      announce("Connect failed: couldn't find the config channel — see the log.", "warning");
      return;
    }
    await closeDevice(device);
    await openDevice(configDevice);
    device = configDevice;
    setConnected(true);
    announce(`Connected: ${configDevice.productName || "M908"}`);
    statusEl.classList.add("connected");
    log("Connected.");
    // What the device declares for each report, which decides how long a
    // reply the browser will hand back to "Read from mouse".
    log(`Device reports:\n${devices.map(describeCollections).join("\n")}`);
  } catch (err) {
    log(`Connect failed: ${err instanceof Error ? err.message : String(err)}`);
    announce(`Connect failed: ${err instanceof Error ? err.message : String(err)}`, "warning");
    if (isOpenRefusedError(err) && isDesktopLinux()) revealLinuxTip();
  }
});

// --- Apply ---

async function applySection(name: string, fn: () => Promise<void>): Promise<boolean> {
  try {
    await fn();
    log(`${name}: ok`);
    return true;
  } catch (err) {
    log(`${name}: FAILED — ${err instanceof Error ? err.message : String(err)}`);
    return false;
  }
}

// Busy state uses aria-disabled rather than disabled: disabling the button
// the user just activated would drop keyboard focus to <body>.
let applying = false;
let reading = false;

const hexRow = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join(" ");

readMouseBtn.addEventListener("click", async () => {
  if (!device || applying || reading) return;
  const ok = confirm(
    "Read the five profiles stored on the mouse into this page?\n\n" +
      "They replace the five profiles shown here. Nothing is written to the mouse. " +
      "Scroll speed can't be read from the M908, so it keeps its current value."
  );
  if (!ok) return;
  reading = true;
  readMouseBtn.setAttribute("aria-disabled", "true");
  readMouseBtn.textContent = "Reading…";
  applyBtn.setAttribute("aria-disabled", "true"); // never read and write at once
  const plan = buildM908ReadPlan();
  log(`Reading the five profiles from the mouse (${plan.length} requests)…`);
  announce("Reading profiles from the mouse…");
  // Reads every request in `plan` into `memory`; returns how many replies
  // came back with fewer data bytes than asked for.
  const runPlan = async (plan: M908ReadRequest[], memory: M908Memory) => {
    let short = 0;
    for (const req of plan) {
      const reply = await readM908Row(device!, req.row);
      const stored = storeM908Reply(memory, req, reply);
      if (stored < req.length) short++;
      // Raw replies go to the log for every settings read, the first button
      // read and the first few short replies, so a read can be checked
      // against the protocol notes.
      if (req.length > 4 || req === plan[3] || (stored < req.length && short <= 6)) {
        const what = `report ${req.row[0]}, ${req.length} byte(s) at ${req.address.toString(16).padStart(4, "0")}`;
        log(`read ${what} → ${reply.length} bytes: ${hexRow(reply)}${stored < req.length ? `  (short: ${stored} of ${req.length} data bytes)` : ""}`);
      }
    }
    return short;
  };
  let memory: M908Memory = new Map();
  try {
    let shortReplies = await runPlan(plan, memory);
    if (shortReplies) {
      const large = buildM908LargeReadPlan();
      log(`${shortReplies} of ${plan.length} replies were shorter than requested; trying again with ${large.length} larger reads.`);
      memory = new Map();
      shortReplies = await runPlan(large, memory);
      if (shortReplies) {
        // A partial read would leave a mix of mouse and page settings, so
        // keep the page as it was and leave the diagnostics in the log.
        const message = `The mouse's replies were shorter than requested, so nothing on this page was changed. The device log shows the raw replies.`;
        log(message);
        announce(message, "warning");
        return;
      }
    }
    const { set, warnings } = decodeM908Memory(memory, profileSet);
    profileSet = set;
    profile = profileSet.profiles[editingSlot];
    renderAll();
    syncSlotControls();
    persist();
    if (warnings.length) log(`Couldn't decode: ${warnings.join(", ")} — kept their current values.`);
    const outcome = warnings.length
      ? `Read the profiles from your mouse, except ${warnings.length} setting${warnings.length === 1 ? "" : "s"} (see the log).`
      : "Read all five profiles from your mouse.";
    log(outcome);
    announce(outcome, warnings.length ? "warning" : "");
  } catch (err) {
    const message = `Reading from the mouse failed: ${err instanceof Error ? err.message : String(err)}. Nothing on this page was changed.`;
    log(message);
    announce(message, "warning");
  } finally {
    reading = false;
    readMouseBtn.removeAttribute("aria-disabled");
    readMouseBtn.textContent = "Read from mouse";
    applyBtn.removeAttribute("aria-disabled");
  }
});

const FULL_WRITE_WARNING =
  "Apply writes all five onboard profiles at once — the M908 has no way to update just one.\n\n" +
  "Whatever is stored in profiles 1-5 right now (including anything set up in Redragon's Windows software) " +
  "will be replaced by the five profiles shown on this page.\n\nContinue?";

applyBtn.addEventListener("click", async () => {
  if (!device || applying || reading) return;
  if (!fullWriteConfirmed) {
    if (!confirm(FULL_WRITE_WARNING)) {
      log("Apply cancelled — nothing was written.");
      return;
    }
    fullWriteConfirmed = true;
  }
  applying = true;
  applyBtn.setAttribute("aria-disabled", "true");
  applyBtn.textContent = "Applying…";

  const steps = buildM908ApplySequence(profileSet.profiles, profileSet.activeProfile);
  let okCount = 0;
  for (const step of steps) {
    const ok = await applySection(step.label, () => sendM908Rows(device!, step.rows));
    if (!ok) {
      // The blocks are one framed write sequence; don't keep sending the
      // rest of it after a failure.
      log(`Stopped after "${step.label}" failed; the remaining ${steps.length - okCount - 1} step(s) weren't sent.`);
      break;
    }
    okCount++;
  }

  log(`Apply Configuration: ${okCount}/${steps.length} steps ok.`);
  if (okCount === steps.length) {
    announce(`Configuration applied — all five profiles written, profile ${profileSet.activeProfile + 1} active.`);
    statusEl.classList.add("connected");
  } else {
    announce(`Apply finished with errors: ${okCount}/${steps.length} steps ok — see the log.`, "warning");
  }
  applying = false;
  applyBtn.removeAttribute("aria-disabled");
  applyBtn.textContent = "Apply to mouse";
});

// --- Init ---

renderPresetOptions();
renderLedModeOptions();
renderSlotControls();
renderAll();
setConnected(false);

if (!isWebHidAvailable()) {
  statusEl.textContent = matchMedia("(pointer: coarse)").matches
    ? "This device can't connect to a mouse — open this page in Chrome or Edge on a computer."
    : "This browser can't connect to a mouse — open this page in Chrome or Edge.";
  statusEl.classList.remove("connected");
  connectBtn.disabled = true;
  offerDesktopHandoff(connectBtn);
  applyBtn.disabled = true;
  document.querySelector<HTMLElement>("#unsupported")!.hidden = false;
  // Apply can never enable here, so don't keep it floating over the page.
  applyBtn.closest(".config-toolbar")?.classList.add("unstuck");
  log(WEBHID_UNAVAILABLE_MESSAGE);
}

initDropdowns();
initRangeSliders();
openSharedProfile();
