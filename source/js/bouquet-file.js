import { bloomOffsetLimit, defaultWeights, flowers, materials, viewWidth, viewHeight } from "./config.js";

export function downloadBlob(blob, filename) {
  const link = document.createElement("a");
  const url = URL.createObjectURL(blob);
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function readBouquetFile(json) {
  const data = JSON.parse(json);
  if (data?.format !== "ascii-florist") throw new Error("Choose an ASCII Florist bouquet JSON file.");
  if (data.version !== 1) throw new Error("This bouquet file version is unsupported.");
  const valid = (condition, message) => {
    if (!condition) throw new Error(message || "The bouquet file contains invalid settings.");
  };
  const inRange = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
  const integer = (value, min, max) => Number.isInteger(value) && inRange(value, min, max);
  const color = value => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
  const design = data.design;
  valid(design && Array.isArray(design.stems) && design.stems.length <= 12 && Array.isArray(design.groups));
  const groupIds = new Set();
  const names = new Set();
  const groups = design.groups.map(group => {
    valid(group && integer(group.id, 1, 1e9) && !groupIds.has(group.id)
      && typeof group.name === "string" && group.name.trim() === group.name && group.name.length > 0
      && group.name.length <= 32 && !names.has(group.name.toLowerCase())
      && integer(group.amount, 0, 100) && group.amount % 5 === 0, "The bouquet file contains an invalid stem group.");
    groupIds.add(group.id);
    names.add(group.name.toLowerCase());
    return { id: group.id, name: group.name, amount: group.amount };
  });
  const stemIds = new Set();
  const stems = design.stems.map(stem => {
    valid(stem && integer(stem.id, 1, 1e9) && !stemIds.has(stem.id) && Object.hasOwn(flowers, stem.kind)
      && (stem.groupId === null || groupIds.has(stem.groupId))
      && (stem.color === null || color(stem.color))
      && Array.isArray(stem.offset) && stem.offset.length === 3
      && stem.offset.every((value, index) => inRange(value, -bloomOffsetLimit[index], bloomOffsetLimit[index])),
    "The bouquet file contains an invalid stem.");
    stemIds.add(stem.id);
    return { kind: stem.kind, id: stem.id, groupId: stem.groupId, offset: stem.offset, color: stem.color?.toLowerCase() ?? null };
  });
  const finish = part => {
    const material = design[part];
    valid(material && color(material.color) && (material.name === "Custom"
      || materials[part].colors.some(([name, hex]) => name === material.name && hex === material.color.toLowerCase())));
    return { name: material.name, color: material.color.toLowerCase() };
  };
  const weights = {};
  for (const element of Object.keys(defaultWeights)) {
    const weight = design.weights?.[element];
    valid(integer(weight, 0, 4));
    weights[element] = weight;
  }
  valid((design.style === "bow" || design.style === "tie") && integer(design.spacing, -3, 3)
    && typeof design.transparent === "boolean");
  const view = data.camera;
  valid(view && inRange(view.yaw, -4 * Math.PI, 4 * Math.PI) && inRange(view.pitch, -Math.PI / 2, Math.PI / 2)
    && inRange(view.zoom, .1, 2.05) && inRange(view.offsetX, -viewWidth * 4, viewWidth * 4)
    && inRange(view.offsetY, -viewHeight * 4, viewHeight * 4), "The bouquet file contains an invalid camera view.");
  return {
    design: { stems, groups, paper: finish("paper"), ribbon: finish("ribbon"),
      style: design.style, spacing: design.spacing, weights, transparent: design.transparent },
    view: { yaw: view.yaw, pitch: view.pitch, zoom: view.zoom, offsetX: view.offsetX, offsetY: view.offsetY },
  };
}
