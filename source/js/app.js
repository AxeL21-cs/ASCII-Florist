import { bloomOffsetLimit, defaultView, defaultWeights, flowers, materials, motionScale, sharpScale, viewWidth, viewHeight } from "./config.js";
import { add, clamp, rgb, tau, times, vertical } from "./math.js";
import { createGeometry } from "./geometry.js";
import { createRenderer, projectionFor } from "./renderer.js";
import { chooseBestView } from "./best-view.js";
import { downloadBlob, readBouquetFile } from "./bouquet-file.js";

let model = [];
const plot = document.querySelector("#bouquet");
const context = plot.getContext("2d");
const preview = document.querySelector(".preview");
const controls = document.querySelector(".controls");
const controlTabs = [...document.querySelectorAll(".control-tab")];
const flowerList = document.querySelector("#flower-list");
const clearBouquet = document.querySelector("#clear-bouquet");
const stemCount = document.querySelector("#stem-count");
const download = document.querySelector("#download");
const empty = document.querySelector("#empty");
const notice = document.querySelector("#notice");
const bloomEditor = document.querySelector("#bloom-editor");
const bloomPicker = document.querySelector("#bloom-picker");
const bloomTools = document.querySelector("#bloom-tools");
const bloomHelp = document.querySelector("#bloom-help");
const bloomPalette = document.querySelector("#bloom-palette");
const bloomHighlight = document.querySelector("#bloom-highlight");
const transparentPng = document.querySelector("#transparent-png");
const fileInput = document.querySelector("#bouquet-file");
const undoButton = document.querySelector("#undo");
const redoButton = document.querySelector("#redo");
const saveBouquet = document.querySelector("#save-bouquet");
const openBouquet = document.querySelector("#open-bouquet");
let selectedStemId = null;
let bloomPickerKey = "";
const spacing = document.querySelector("#spacing");
const spacingValue = document.querySelector("#spacing-value");
const spacingNames = ["Tightest", "Tighter", "Tight", "Default", "Airy", "Airier", "Airiest"];
const weightElement = document.querySelector("#weight-element");
const weightSlider = document.querySelector("#stroke-weight");
const weightValue = document.querySelector("#weight-value");
const weightNames = ["Fine", "Light", "Standard", "Strong", "Bold"];
const groupList = document.querySelector("#group-list");
const groupCount = document.querySelector("#group-count");
const groupAmount = document.querySelector("#group-amount");
const groupHelp = document.querySelector("#group-help");
const groupPicker = document.querySelector("#group-picker");
const groupEditor = document.querySelector("#group-editor");
const groupEmpty = document.querySelector("#group-empty");
const newGroup = document.querySelector("#new-group");
const renameGroup = document.querySelector("#rename-group");
const deleteGroup = document.querySelector("#delete-group");
const renameForm = document.querySelector("#group-rename-form");
const groupName = document.querySelector("#group-name");
const cancelRename = document.querySelector("#cancel-rename");
let stemId = 0;
let nextGroupId = 2;
let groupPickerKey = "";
let groupListKey = "";
const styleButtons = [...document.querySelectorAll("[data-style]")];
const flowerControls = new Map();
const materialControls = {};
let noticeTimer;
const state = {
  stems: ["rose", "daisy", "lavender", "tulip", "rose"].map(makeStem),
  paper: { name: materials.paper.colors[0][0], color: materials.paper.colors[0][1] },
  ribbon: { name: materials.ribbon.colors[0][0], color: materials.ribbon.colors[0][1] },
  style: "bow",
  spacing: 0,
  transparent: false,
  weights: { ...defaultWeights },
  groups: new Map([[1, { id: 1, name: "Group 1", amount: 65 }]]),
  activeGroupId: 1,
};
const undoStack = [];
const redoStack = [];
let currentDesign = "";
let sliderGesture = null;

plot.width = viewWidth * sharpScale;
plot.height = viewHeight * sharpScale;
const typeface = getComputedStyle(plot).getPropertyValue("--mono").trim();

function create(tag, className, content) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (content !== undefined) element.textContent = content;
  return element;
}

function selectControlTab(selected) {
  for (const tab of controlTabs) {
    const active = tab === selected;
    tab.setAttribute("aria-selected", String(active));
    tab.tabIndex = active ? 0 : -1;
    document.getElementById(tab.getAttribute("aria-controls")).hidden = !active;
  }
}

for (const [index, tab] of controlTabs.entries()) {
  tab.addEventListener("click", () => selectControlTab(tab));
  tab.addEventListener("keydown", event => {
    const last = controlTabs.length - 1;
    let next;
    if (event.key === "Home") next = 0;
    else if (event.key === "End") next = last;
    else if (event.key === "ArrowRight") next = index === last ? 0 : index + 1;
    else if (event.key === "ArrowLeft") next = index === 0 ? last : index - 1;
    else return;
    event.preventDefault();
    selectControlTab(controlTabs[next]);
    controlTabs[next].focus({ preventScroll: true });
  });
}
new ResizeObserver(() => controls.style.setProperty("--preview-height", preview.offsetHeight + "px")).observe(preview);

function makeStem(kind) {
  return { kind, id: ++stemId, groupId: null, offset: [0, 0, 0], color: null };
}

function namedStems() {
  const totals = new Map();
  const seen = new Map();
  for (const { kind } of state.stems) totals.set(kind, (totals.get(kind) || 0) + 1);
  return state.stems.map(stem => {
    const sequence = (seen.get(stem.kind) || 0) + 1;
    seen.set(stem.kind, sequence);
    const name = flowers[stem.kind].name + (totals.get(stem.kind) > 1 ? " " + sequence : "");
    return { stem, name };
  });
}

function selectedStem() {
  return state.stems.find(stem => stem.id === selectedStemId);
}

const bloomSwatches = [
  ["Original", null], ["Burgundy", "#9f3254"], ["Blush", "#d68396"], ["Marigold", "#c18a29"],
  ["Iris", "#7860a2"], ["Cornflower", "#557fa9"],
];
const bloomColorButtons = [];
const customBloomLabel = create("label", "custom-color");
const customBloomInput = create("input");
customBloomInput.type = "color";
customBloomInput.setAttribute("aria-label", "Custom flower color");
customBloomLabel.title = "Custom flower color";
customBloomLabel.append(customBloomInput);
for (const [name, color] of bloomSwatches) {
  const button = create("button", "swatch");
  button.type = "button";
  button.title = name;
  button.setAttribute("aria-label", name + " flower color");
  if (color) button.style.setProperty("--swatch", color);
  button.addEventListener("click", () => changeBloomColor(color));
  bloomColorButtons.push({ button, color });
  bloomPalette.append(button);
}
bloomPalette.append(customBloomLabel);
customBloomInput.addEventListener("input", () => changeBloomColor(customBloomInput.value));
customBloomInput.addEventListener("change", () => changeBloomColor(customBloomInput.value));

function updateBloomEditor() {
  const stems = namedStems().map(({ stem, name }) => {
    const groupName = state.groups.get(stem.groupId)?.name;
    return [stem.id, groupName ? name + " · " + groupName : name];
  });
  const key = JSON.stringify(stems);
  if (key !== bloomPickerKey) {
    const options = stems.map(([id, name]) => {
      const option = create("option", "", name);
      option.value = id;
      return option;
    });
    const emptyOption = create("option", "", "Choose a bloom");
    emptyOption.value = "";
    bloomPicker.replaceChildren(emptyOption, ...options);
    bloomPickerKey = key;
  }
  const stem = selectedStem();
  if (!stem) selectedStemId = null;
  bloomPicker.disabled = !stems.length;
  bloomPicker.value = stem?.id ?? "";
  bloomTools.hidden = !stem;
  bloomHelp.hidden = Boolean(stem);
  bloomHelp.textContent = stems.length ? "Select a bloom in the preview or choose a stem here." : "Add a stem to start editing.";
  if (!stem) return;
  const baseColor = flowers[stem.kind].color;
  bloomColorButtons[0].button.style.setProperty("--swatch", baseColor);
  for (const { button, color } of bloomColorButtons) button.setAttribute("aria-pressed", String(stem.color === color));
  const isCustom = Boolean(stem.color) && !bloomSwatches.some(([, color]) => stem.color === color);
  customBloomLabel.dataset.selected = isCustom;
  customBloomInput.value = stem.color || baseColor;
  customBloomLabel.style.setProperty("--swatch", isCustom ? stem.color : "#f1ebdf");
  if (isCustom) {
    const [r, g, b] = rgb(stem.color);
    customBloomLabel.style.setProperty("--swatch-ink", .299 * r + .587 * g + .114 * b > 145 ? "#252e25" : "#fffaf0");
  } else customBloomLabel.style.removeProperty("--swatch-ink");
}

function selectBloom(id, reveal = false) {
  selectedStemId = id;
  if (id && reveal) {
    selectControlTab(controlTabs[0]);
    bloomEditor.open = true;
  }
  updateBloomEditor();
  updateBloomMarker();
}

function changeBloomColor(color) {
  const stem = selectedStem();
  if (!stem || stem.color === color) return;
  stem.color = color;
  updateBloomEditor();
  requestEditPreview();
  recordEdit();
}

bloomPicker.addEventListener("change", () => selectBloom(Number(bloomPicker.value) || null));

function makeFlowerMenu() {
  for (const [kind, flower] of Object.entries(flowers)) {
    const card = create("div", "flower-card");
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", flower.name);
    const art = create("pre", "flower-art", flower.icon.join("\n"));
    art.style.color = flower.edge;
    art.setAttribute("aria-hidden", "true");
    const row = create("div", "flower-row");
    const stepper = create("div", "stepper");
    const remove = create("button", "remove", "−");
    const add = create("button", "add", "+");
    const count = create("span", "quantity");
    remove.type = add.type = "button";
    remove.setAttribute("aria-label", "Remove one " + flower.name.toLowerCase() + " stem");
    add.setAttribute("aria-label", "Add one " + flower.name.toLowerCase() + " stem");
    remove.addEventListener("click", () => {
      const index = state.stems.findLastIndex(stem => stem.kind === kind);
      if (index >= 0) {
        state.stems.splice(index, 1);
        update();
        recordEdit();
      }
    });
    add.addEventListener("click", () => {
      if (state.stems.length < 12) {
        state.stems.push(makeStem(kind));
        update();
        recordEdit();
      }
    });
    stepper.append(remove, count, add);
    row.append(create("span", "flower-name", flower.name), stepper);
    card.append(art, row);
    flowerList.append(card);
    flowerControls.set(kind, { card, count, remove, add });
  }
}

function syncGroupSelection(group) {
  const count = state.stems.filter(stem => stem.groupId === group.id).length;
  groupCount.value = count + " selected";
  groupAmount.disabled = count < 2;
  groupAmount.value = group.amount;
  groupAmount.setAttribute("aria-valuetext", group.amount ? "Grouping strength " + group.amount + "%" : "Original");
}

function assignStem(stem, groupId) {
  const movesBlooms = [stem.groupId, groupId].some(id =>
    state.groups.get(id)?.amount && state.stems.some(other => other !== stem && other.groupId === id));
  stem.groupId = groupId;
  updateGroupMenu();
  updateBloomEditor();
  if (movesBlooms) requestEditPreview();
  recordEdit();
}

function updateGroupMenu() {
  const groups = [...state.groups.values()];
  const namesKey = JSON.stringify(groups.map(({ id, name }) => [id, name]));
  const active = state.groups.get(state.activeGroupId);
  if (groupPickerKey !== namesKey) {
    const options = groups.map(({ id, name }) => {
      const option = create("option", "", name);
      option.value = id;
      return option;
    });
    if (!options.length) options.push(create("option", "", "No groups"));
    groupPicker.replaceChildren(...options);
    groupPickerKey = namesKey;
  }
  groupPicker.disabled = !active;
  groupEditor.hidden = !active;
  groupEmpty.hidden = Boolean(active);
  if (!active) return;
  groupPicker.value = active.id;
  syncGroupSelection(active);

  const rosterKey = JSON.stringify([active.id, namesKey, ...state.stems.map(({ id, groupId }) => [id, groupId])]);
  if (rosterKey === groupListKey) return;
  groupListKey = rosterKey;
  groupHelp.textContent = state.stems.length < 2 ? "Add at least two stems to make a group."
    : "Select two or more stems to move them closer together.";
  const focusedStem = groupList.contains(document.activeElement) ? document.activeElement.dataset.stemId : null;
  const choices = namedStems().map(({ stem, name }) => {
    const { id, groupId } = stem;
    if (groupId !== null && groupId !== active.id) {
      const owner = state.groups.get(groupId);
      const item = create("div", "stem-assignment");
      const move = create("button", "group-action", "Move here");
      move.type = "button";
      move.dataset.stemId = id;
      move.setAttribute("aria-label", "Move " + name + " from " + owner.name + " to " + active.name);
      move.addEventListener("click", () => assignStem(stem, active.id));
      item.append(create("span", "", name), create("span", "stem-origin", owner.name), move);
      return item;
    }

    const label = create("label", "stem-choice");
    const checkbox = create("input");
    checkbox.type = "checkbox";
    checkbox.dataset.stemId = id;
    checkbox.checked = groupId === active.id;
    checkbox.addEventListener("change", () => assignStem(stem, checkbox.checked ? active.id : null));
    label.append(checkbox, create("span", "", name));
    return label;
  });
  groupList.replaceChildren(...choices);
  if (focusedStem) groupList.querySelector('[data-stem-id="' + focusedStem + '"]')?.focus({ preventScroll: true });
}

function closeGroupRename() {
  renameForm.hidden = true;
  renameGroup.setAttribute("aria-expanded", "false");
  groupName.setCustomValidity("");
}

function groupNameExists(name, exceptId) {
  return [...state.groups.values()].some(group => group.id !== exceptId && group.name.toLowerCase() === name.toLowerCase());
}

function makePalette(part, material) {
  const palette = document.querySelector("#" + part + "-palette");
  const buttons = material.colors.map(([name, color]) => {
    const button = create("button", "swatch");
    button.type = "button";
    button.title = name;
    button.style.setProperty("--swatch", color);
    button.setAttribute("aria-label", name + " " + material.label);
    button.addEventListener("click", () => {
      state[part] = { name, color };
      update();
      recordEdit();
    });
    palette.append(button);
    return { button, name };
  });
  const label = create("label", "custom-color");
  label.title = "Custom " + material.label + " color";
  const input = create("input");
  input.type = "color";
  input.value = state[part].color;
  input.setAttribute("aria-label", label.title);
  const setCustomColor = () => {
    state[part] = { name: "Custom", color: input.value };
    update();
    recordEdit();
  };
  input.addEventListener("input", setCustomColor);
  input.addEventListener("change", setCustomColor);
  label.append(input);
  palette.append(label);
  materialControls[part] = { buttons, label, input, name: document.querySelector("#" + part + "-name") };
}

function designData() {
  return {
    stems: state.stems, groups: [...state.groups.values()], paper: state.paper, ribbon: state.ribbon,
    style: state.style, spacing: state.spacing, weights: state.weights, transparent: state.transparent,
  };
}

function syncHistoryButtons() {
  undoButton.disabled = !undoStack.length;
  redoButton.disabled = !redoStack.length;
}

function recordEdit(source) {
  const next = JSON.stringify(designData());
  if (next === currentDesign) return;
  if (sliderGesture && sliderGesture.input !== source) sliderGesture = null;
  const gesture = sliderGesture?.input === source ? sliderGesture : null;
  if (!gesture?.recorded) {
    undoStack.push(currentDesign);
    if (undoStack.length > 100) undoStack.shift();
    if (gesture) gesture.previousRedo = redoStack.slice();
    redoStack.length = 0;
    if (gesture) gesture.recorded = true;
  }
  currentDesign = next;
  syncHistoryButtons();
}

function applyDesign(design, view) {
  Object.assign(state, design, { groups: new Map(design.groups.map(group => [group.id, group])) });
  if (!state.groups.has(state.activeGroupId)) state.activeGroupId = state.groups.keys().next().value ?? null;
  for (const stem of state.stems) stemId = Math.max(stemId, stem.id);
  for (const id of state.groups.keys()) nextGroupId = Math.max(nextGroupId, id + 1);
  if (view) {
    cameraTransition = null;
    Object.assign(camera, view);
  }
  closeGroupRename();
  syncSpacingSlider();
  syncWeightSlider();
  transparentPng.checked = state.transparent;
  update();
}

function restoreHistory(from, to) {
  if (!from.length) return;
  sliderGesture = null;
  to.push(currentDesign);
  currentDesign = from.pop();
  applyDesign(JSON.parse(currentDesign));
  syncHistoryButtons();
}

function finishSliderGesture(event) {
  if (sliderGesture?.pointer === event.pointerId) {
    if (sliderGesture.recorded && undoStack.at(-1) === currentDesign) {
      undoStack.pop();
      redoStack.push(...sliderGesture.previousRedo);
    }
    sliderGesture = null;
    syncHistoryButtons();
  }
}

for (const input of [groupAmount, spacing, weightSlider]) {
  input.addEventListener("pointerdown", event => {
    sliderGesture = { input, pointer: event.pointerId, recorded: false };
  });
}
window.addEventListener("pointerup", finishSliderGesture);
window.addEventListener("pointercancel", finishSliderGesture);
undoButton.addEventListener("click", () => restoreHistory(undoStack, redoStack));
redoButton.addEventListener("click", () => restoreHistory(redoStack, undoStack));
document.addEventListener("keydown", event => {
  if ((!event.ctrlKey && !event.metaKey) || event.altKey || event.target.isContentEditable
      || event.target.matches?.("input[type=text], textarea")) return;
  const key = event.key.toLowerCase();
  if (key !== "z" && key !== "y") return;
  event.preventDefault();
  if (key === "y" || event.shiftKey) restoreHistory(redoStack, undoStack);
  else restoreHistory(undoStack, redoStack);
});

saveBouquet.addEventListener("click", () => {
  const file = { format: "ascii-florist", version: 1, design: designData(), camera: { ...camera } };
  downloadBlob(new Blob([JSON.stringify(file, null, 2)], { type: "application/json" }), "ascii-florist-bouquet.json");
});
openBouquet.addEventListener("click", () => fileInput.click());
let openSequence = 0;
fileInput.addEventListener("change", async () => {
  const file = fileInput.files[0];
  fileInput.value = "";
  if (!file) return;
  const sequence = ++openSequence;
  try {
    if (file.size > 1024 * 1024) throw new Error("Choose a bouquet file smaller than 1 MB.");
    const restored = readBouquetFile(await file.text());
    if (sequence !== openSequence) return;
    selectedStemId = null;
    applyDesign(restored.design, restored.view);
    recordEdit();
    showNotice("Bouquet opened.");
  } catch (error) {
    if (sequence === openSequence) showNotice(error instanceof SyntaxError ? "This bouquet file is not valid JSON." : error.message);
  }
});

const camera = { ...defaultView };
const resetView = document.querySelector("#reset-view");
const bestView = document.querySelector("#best-view");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
let cameraTransition = null;
const pointers = new Map();
let drawFrame = 0;
let wheelEnd = 0;
let editEnd = 0;
let sceneDirty = true;
let weightsDirty = true;
let previewScale = sharpScale;
let stemGeometry = [];
let arrangementKey = "";
let ribbonStart = 0;

const geometry = createGeometry(state);
const { makeStems, wrap, ribbon, bloomRegions, paperPanels, paperVertices } = geometry;
const renderer = createRenderer(context, typeface, geometry);
const { drawBouquet, projectedBounds, visible } = renderer;

function rebuildScene() {
  if (!sceneDirty) return;
  const stems = state.stems.map(({ id, kind, groupId, offset, color }) =>
    [id, kind, groupId, state.groups.get(groupId)?.amount, offset, color]);
  const key = JSON.stringify([state.spacing, stems]);
  if (key !== arrangementKey) {
    stemGeometry = makeStems();
    arrangementKey = key;
  }
  model = [...stemGeometry];
  paperPanels.length = 0;
  paperVertices.length = 0;
  if (model.length) {
    wrap(model);
    ribbonStart = model.length;
    ribbon(model);
  }
  renderer.setScene(model);
  sceneDirty = false;
  weightsDirty = true;
}

function prepareScene() {
  rebuildScene();
  if (!weightsDirty) return;
  renderer.setWeights(state.weights);
  weightsDirty = false;
}

function requestDraw() {
  if (drawFrame) return;
  drawFrame = requestAnimationFrame(time => {
    drawFrame = 0;
    prepareScene();
    advanceCamera(time);
    const nextScale = pointers.size || wheelEnd || editEnd || cameraTransition ? motionScale : sharpScale;
    if (previewScale !== nextScale) {
      previewScale = nextScale;
      plot.width = viewWidth * previewScale;
      plot.height = viewHeight * previewScale;
    }
    drawBouquet(context, previewScale, camera);
    updateBloomMarker();
    if (cameraTransition) requestDraw();
  });
}

function advanceCamera(time) {
  if (!cameraTransition) return;
  const { from, to, start, turn } = cameraTransition;
  const progress = clamp((time - start) / 330, 0, 1);
  if (progress === 1 || reducedMotion.matches) {
    Object.assign(camera, to);
    cameraTransition = null;
    return;
  }
  const t = progress * progress * (3 - 2 * progress);
  camera.yaw = from.yaw + turn * t;
  for (const key of ["pitch", "zoom", "offsetX", "offsetY"]) {
    camera[key] = from[key] + (to[key] - from[key]) * t;
  }
}

function alignCamera() {
  prepareScene();
  if (!bloomRegions.length) return;
  animateCameraTo(chooseBestView({ model, ribbonStart, bloomRegions, renderer }));
}

function animateCameraTo(to) {
  const from = { ...camera };
  const turn = Math.atan2(Math.sin(to.yaw - from.yaw), Math.cos(to.yaw - from.yaw));
  const alreadyAligned = Math.abs(turn) < .00001
    && ["pitch", "zoom", "offsetX", "offsetY"].every(key => Math.abs(from[key] - to[key]) < .00001);
  if (reducedMotion.matches || alreadyAligned) {
    Object.assign(camera, to);
    cameraTransition = null;
  } else {
    cameraTransition = { from, to, turn, start: performance.now() };
  }
  requestDraw();
}

function updateBloomMarker() {
  const region = selectedStemId && bloomRegions.find(bloom => bloom.id === selectedStemId);
  if (!region) {
    bloomHighlight.hidden = true;
    return;
  }
  const { left, right, top, bottom } = projectedBounds(projectionFor(camera).project, region.start, region.end);
  bloomHighlight.hidden = right < 0 || left > viewWidth || bottom < 0 || top > viewHeight;
  bloomHighlight.style.left = (left + right) / (2 * viewWidth) * 100 + "%";
  bloomHighlight.style.top = (top + bottom) / (2 * viewHeight) * 100 + "%";
  bloomHighlight.style.width = (right - left + 12) / viewWidth * 100 + "%";
  bloomHighlight.style.height = (bottom - top + 12) / viewHeight * 100 + "%";
}

function bloomAt(clientX, clientY, touch) {
  const bounds = plot.getBoundingClientRect();
  const x = (clientX - bounds.left) / bounds.width * viewWidth;
  const y = (clientY - bounds.top) / bounds.height * viewHeight;
  if (x < 0 || y < 0 || x > viewWidth || y > viewHeight) return null;
  const radius = (touch ? 12 : 5) * viewWidth / bounds.width;
  let best = null, score = Infinity;
  for (let index = visible.length - 1; index >= 0; index--) {
    const entry = visible[index];
    if (!entry.item.stemId) continue;
    const range = radius + entry.size * .42;
    const distance = (entry.x - x) ** 2 + (entry.y - y) ** 2;
    if (distance > range ** 2) continue;
    // Keep nearer glyphs favored where the blooms overlap.
    const rank = distance / range ** 2 - entry.depth * .095;
    if (rank < score) {
      score = rank;
      best = entry.item.stemId;
    }
  }
  return best;
}
function moveBloom(direction) {
  const stem = selectedStem();
  if (!stem) return;
  const { right } = projectionFor(camera);
  const front = [Math.sin(camera.yaw), 0, Math.cos(camera.yaw)];
  const axes = { left: times(right, -1), right, up: vertical, down: times(vertical, -1), forward: front, back: times(front, -1) };
  stem.offset = add(stem.offset, times(axes[direction], .16)).map((value, axis) =>
    clamp(value, -bloomOffsetLimit[axis], bloomOffsetLimit[axis]));
  requestEditPreview();
  recordEdit();
}

for (const button of document.querySelectorAll("[data-nudge]")) {
  button.addEventListener("click", () => moveBloom(button.dataset.nudge));
}
document.querySelector("#reset-bloom").addEventListener("click", () => {
  const stem = selectedStem();
  if (!stem || !stem.offset.some(Boolean)) return;
  stem.offset = [0, 0, 0];
  requestEditPreview();
  recordEdit();
});
document.querySelector("#focus-bloom").addEventListener("click", () => {
  prepareScene();
  const region = bloomRegions.find(bloom => bloom.id === selectedStemId);
  if (!region) return;
  const view = { ...camera, offsetX: 0, offsetY: 0, zoom: 1 };
  const { left, right, top, bottom } = projectedBounds(projectionFor(view).project, region.start, region.end);
  view.zoom = Math.min(2.05, Math.max(camera.zoom, 1.24, 205 / Math.max(right - left, bottom - top)));
  view.offsetX = (viewWidth - left - right) / 2;
  view.offsetY = (viewHeight - top - bottom) / 2;
  animateCameraTo(view);
});

function orbit(x, y) {
  cameraTransition = null;
  camera.yaw = (camera.yaw - x) % tau;
  camera.pitch = clamp(camera.pitch + y, -Math.PI / 2, Math.PI / 2);
  requestDraw();
}

function zoomBy(factor) {
  cameraTransition = null;
  camera.zoom = clamp(camera.zoom * factor, .62, 2.05);
  requestDraw();
}

function resetCamera() {
  cameraTransition = null;
  clearTimeout(wheelEnd);
  wheelEnd = 0;
  Object.assign(camera, defaultView);
  requestDraw();
}

function pointerGap() {
  const [a, b] = pointers.values();
  return b ? Math.hypot(b.x - a.x, b.y - a.y) : 0;
}

function requestEditPreview() {
  sceneDirty = true;
  requestInteractivePreview();
}

function requestInteractivePreview() {
  clearTimeout(editEnd);
  editEnd = setTimeout(() => {
    editEnd = 0;
    requestDraw();
  }, 120);
  requestDraw();
}

bestView.addEventListener("click", alignCamera);
resetView.addEventListener("click", resetCamera);
clearBouquet.addEventListener("click", () => {
  state.stems.length = 0;
  cameraTransition = null;
  clearTimeout(noticeTimer);
  notice.hidden = true;
  update();
  recordEdit();
});

groupPicker.addEventListener("change", () => {
  state.activeGroupId = Number(groupPicker.value);
  closeGroupRename();
  updateGroupMenu();
});
newGroup.addEventListener("click", () => {
  let id = nextGroupId;
  while (groupNameExists("Group " + id)) id++;
  nextGroupId = id + 1;
  state.groups.set(id, { id, name: "Group " + id, amount: 65 });
  state.activeGroupId = id;
  closeGroupRename();
  updateGroupMenu();
  groupPicker.focus({ preventScroll: true });
  recordEdit();
});
renameGroup.addEventListener("click", () => {
  const active = state.groups.get(state.activeGroupId);
  if (!renameForm.hidden) {
    closeGroupRename();
    return;
  }
  groupName.value = active.name;
  renameForm.hidden = false;
  renameGroup.setAttribute("aria-expanded", "true");
  groupName.focus();
  groupName.select();
});
groupName.addEventListener("input", () => groupName.setCustomValidity(""));
renameForm.addEventListener("submit", event => {
  event.preventDefault();
  const active = state.groups.get(state.activeGroupId);
  const name = groupName.value.trim();
  if (!name || groupNameExists(name, active.id)) {
    groupName.setCustomValidity(name ? "Choose a different name for this group." : "Enter a group name.");
    groupName.reportValidity();
    return;
  }
  active.name = name;
  closeGroupRename();
  updateGroupMenu();
  updateBloomEditor();
  renameGroup.focus({ preventScroll: true });
  recordEdit();
});
cancelRename.addEventListener("click", () => {
  closeGroupRename();
  renameGroup.focus({ preventScroll: true });
});
renameForm.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    event.preventDefault();
    cancelRename.click();
  }
});
deleteGroup.addEventListener("click", () => {
  const id = state.activeGroupId;
  state.groups.delete(id);
  for (const stem of state.stems) {
    if (stem.groupId === id) stem.groupId = null;
  }
  state.activeGroupId = state.groups.keys().next().value ?? null;
  closeGroupRename();
  updateGroupMenu();
  updateBloomEditor();
  (state.activeGroupId === null ? newGroup : groupPicker).focus({ preventScroll: true });
  requestEditPreview();
  recordEdit();
});
groupAmount.addEventListener("input", () => {
  const active = state.groups.get(state.activeGroupId);
  if (!active || groupAmount.disabled) return;
  active.amount = groupAmount.valueAsNumber;
  groupAmount.setAttribute("aria-valuetext", active.amount ? "Grouping strength " + active.amount + "%" : "Original");
  requestEditPreview();
  recordEdit(groupAmount);
});
function syncSpacingSlider() {
  if (spacing.valueAsNumber !== state.spacing) spacing.value = state.spacing;
  const label = spacingNames[state.spacing + 3];
  spacingValue.textContent = label;
  spacing.setAttribute("aria-valuetext", label);
}
spacing.addEventListener("input", () => {
  state.spacing = spacing.valueAsNumber;
  syncSpacingSlider();
  requestEditPreview();
  recordEdit(spacing);
});
function syncWeightSlider() {
  const value = state.weights[weightElement.value];
  if (weightSlider.valueAsNumber !== value) weightSlider.value = value;
  weightValue.textContent = weightNames[value];
  weightSlider.setAttribute("aria-valuetext", weightNames[value]);
}
weightElement.addEventListener("change", syncWeightSlider);
weightSlider.addEventListener("input", () => {
  state.weights[weightElement.value] = weightSlider.valueAsNumber;
  syncWeightSlider();
  weightsDirty = true;
  requestInteractivePreview();
  recordEdit(weightSlider);
});
transparentPng.addEventListener("change", () => {
  state.transparent = transparentPng.checked;
  recordEdit();
});
plot.addEventListener("pointerdown", event => {
  if (!state.stems.length || event.button !== 0 || pointers.size >= 2) return;
  cameraTransition = null;
  plot.setPointerCapture(event.pointerId);
  for (const position of pointers.values()) position.tap = false;
  pointers.set(event.pointerId, {
    x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY,
    tap: pointers.size === 0, touch: event.pointerType === "touch",
  });
});
plot.addEventListener("pointermove", event => {
  const old = pointers.get(event.pointerId);
  if (!old) return;
  const previousGap = pointerGap();
  const position = { ...old, x: event.clientX, y: event.clientY };
  pointers.set(event.pointerId, position);
  if (pointers.size === 1) {
    if (position.tap && Math.hypot(position.x - position.startX, position.y - position.startY) < (position.touch ? 8 : 5)) return;
    const speed = 4.1 / Math.max(plot.clientWidth, 300);
    orbit((position.x - (position.tap ? position.startX : old.x)) * speed,
      (position.y - (position.tap ? position.startY : old.y)) * speed);
    position.tap = false;
    plot.classList.add("is-dragging");
  } else {
    const gap = pointerGap();
    if (gap > 0 && previousGap > 0) zoomBy(gap / previousGap);
  }
});
function finishPointer(event) {
  const position = pointers.get(event.pointerId);
  if (position?.tap && event.type === "pointerup" && pointers.size === 1) {
    selectBloom(bloomAt(event.clientX, event.clientY, position.touch), true);
  }
  if (pointers.delete(event.pointerId) && !pointers.size) {
    plot.classList.remove("is-dragging");
    if (previewScale === motionScale) requestDraw();
  }
}
plot.addEventListener("lostpointercapture", finishPointer);
plot.addEventListener("pointercancel", finishPointer);
plot.addEventListener("pointerup", finishPointer);
plot.addEventListener("wheel", event => {
  if (!state.stems.length) return;
  event.preventDefault();
  const units = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? plot.clientHeight : 1;
  clearTimeout(wheelEnd);
  wheelEnd = setTimeout(() => {
    wheelEnd = 0;
    if (!pointers.size) requestDraw();
  }, 120);
  zoomBy(Math.exp(clamp(-event.deltaY * units * .0014, -.27, .27)));
}, { passive: false });
plot.addEventListener("keydown", event => {
  if (!state.stems.length) return;
  switch (event.key) {
    case "ArrowLeft": orbit(-.17, 0); break;
    case "ArrowRight": orbit(.17, 0); break;
    case "ArrowUp": orbit(0, -.14); break;
    case "ArrowDown": orbit(0, .14); break;
    case "+": case "=": zoomBy(1.12); break;
    case "-": case "_": zoomBy(1 / 1.12); break;
    case "Home": resetCamera(); break;
    default: return;
  }
  event.preventDefault();
});


function update() {
  const size = state.stems.length;
  const description = [];
  for (const [kind, controls] of flowerControls) {
    const count = state.stems.filter(stem => stem.kind === kind).length;
    controls.count.textContent = count;
    controls.count.setAttribute("aria-label", count + " in the bouquet");
    controls.remove.disabled = count === 0;
    controls.add.disabled = size === 12;
    controls.card.dataset.selected = count > 0;
    if (count) description.push(count + " " + (count === 1 ? flowers[kind].name.toLowerCase() + " stem" : flowers[kind].plural));
  }
  for (const [part, controls] of Object.entries(materialControls)) {
    const selected = state[part];
    controls.name.textContent = selected.name === "Custom" ? selected.color.toUpperCase() : selected.name;
    controls.label.dataset.selected = selected.name === "Custom";
    if (selected.name === "Custom") {
      controls.input.value = selected.color;
      controls.label.style.setProperty("--swatch", selected.color);
      const [r, g, b] = rgb(selected.color);
      controls.label.style.setProperty("--swatch-ink", .299 * r + .587 * g + .114 * b > 145 ? "#252e25" : "#fffaf0");
    }
    for (const { button, name } of controls.buttons) {
      button.setAttribute("aria-pressed", selected.name === name);
    }
  }
  for (const button of styleButtons) {
    button.setAttribute("aria-pressed", state.style === button.dataset.style);
  }
  stemCount.textContent = size + (size === 1 ? " stem" : " stems");
  plot.setAttribute("aria-label", size
    ? "3D ASCII bouquet with " + description.join(", ") + ", " + state.paper.name.toLowerCase() +
      " paper, and a " + state.ribbon.name.toLowerCase() + " ribbon " + state.style
    : "Empty bouquet");
  download.disabled = size === 0;
  resetView.disabled = size === 0;
  bestView.disabled = size === 0;
  clearBouquet.disabled = size === 0;
  updateGroupMenu();
  updateBloomEditor();
  empty.hidden = size > 0;
  sceneDirty = true;
  requestDraw();
}

function showNotice(message) {
  clearTimeout(noticeTimer);
  notice.hidden = false;
  notice.textContent = message;
  noticeTimer = setTimeout(() => { notice.hidden = true; }, 3500);
}

download.addEventListener("click", () => {
  const view = { ...camera };
  prepareScene();
  const image = create("canvas");
  image.width = viewWidth * sharpScale;
  image.height = viewHeight * sharpScale;
  drawBouquet(image.getContext("2d"), sharpScale, view, state.transparent);
  image.toBlob(blob => {
    if (!blob) {
      showNotice("PNG export failed. Please try again.");
      return;
    }
    downloadBlob(blob, "ascii-florist-bouquet.png");
    showNotice("PNG download started.");
  }, "image/png");
});

makeFlowerMenu();
for (const [part, material] of Object.entries(materials)) makePalette(part, material);
for (const button of styleButtons) {
  button.addEventListener("click", () => {
    state.style = button.dataset.style;
    update();
    recordEdit();
  });
}
update();
currentDesign = JSON.stringify(designData());
