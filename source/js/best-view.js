import { defaultView, viewWidth, viewHeight } from "./config.js";
import { clamp, dot } from "./math.js";
import { cameraDistance, projectionFor } from "./renderer.js";

const bloomSamples = [
  [0, 0], [-.72, 0], [.72, 0], [0, -.72], [0, .72],
  [-.48, -.48], [.48, -.48], [-.48, .48], [.48, .48],
];

function rateView(yaw, pitch, checkPaper, { model, ribbonStart, bloomRegions, renderer }) {
  const { recordPaperDepth, projectedBounds, hiddenByPaper } = renderer;
  const view = { ...defaultView, yaw, pitch, zoom: 1 };
  const { project, focal, forward } = projectionFor(view);
  if (checkPaper) recordPaperDepth(project);
  const heads = bloomRegions.map(region => {
    const box = projectedBounds(project, region.start, region.end);
    const facing = dot(region.normal, forward);
    const spire = region.kind === "lavender" || region.kind === "breath";
    return {
      x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2,
      rx: (box.right - box.left) / 2, ry: (box.bottom - box.top) / 2,
      depth: box.depth, detail: spire ? 1 - Math.abs(facing) * .62 : clamp((1 + facing) / 2, 0, 1),
    };
  });

  let visibility = 0;
  let recognizable = 0;
  let detail = 0;
  // Sample each head's silhouette against nearer heads and the wrapped paper.
  for (const head of heads) {
    let clear = 0;
    const factor = focal / (cameraDistance - head.depth);
    for (const [sx, sy] of bloomSamples) {
      const x = head.x + sx * head.rx;
      const y = head.y + sy * head.ry;
      if (checkPaper && hiddenByPaper(x, y, head.depth, factor, focal)) continue;
      const overlaps = heads.some(other => {
        if (other.depth <= head.depth + .05) return false;
        const dx = (x - other.x) / other.rx;
        const dy = (y - other.y) / other.ry;
        return dx * dx + dy * dy < 1;
      });
      if (!overlaps) clear++;
    }
    const fraction = clear / bloomSamples.length;
    visibility += fraction;
    recognizable += Math.min(1, fraction / .65);
    detail += head.detail * fraction;
  }

  let ribbonVisibility = 0;
  if (checkPaper) {
    const point = {};
    let total = 0;
    for (let i = ribbonStart; i < model.length; i += 3) {
      project(model[i].p, point);
      if (!hiddenByPaper(point.x, point.y, point.depth, point.factor, focal)) ribbonVisibility++;
      total++;
    }
    ribbonVisibility /= total;
  }
  const faceWeight = heads.length === 1 ? 1.6 : .43;
  const bloomScore = (visibility + .38 * recognizable + faceWeight * detail) / heads.length;
  const wrapperScore = .15 * forward[2] + .05 * (1 - Math.abs(pitch - .24));
  return { view, score: bloomScore + wrapperScore + .10 * ribbonVisibility };
}

export function chooseBestView(scene) {
  const { model, renderer } = scene;
  const rate = (yaw, pitch, checkPaper) => rateView(yaw, pitch, checkPaper, scene);
  const candidates = [];
  // Start around the front of the wrap, then check actual paper occlusion on the strongest angles.
  for (const yaw of [0, -.23, .23, -.47, .47, -.71, .71, -.95, .95, -1.19, 1.19]) {
    for (const pitch of [.06, .19, .34, .48, .63]) candidates.push(rate(yaw, pitch, false));
  }
  candidates.sort((a, b) => b.score - a.score);
  let best = { score: -Infinity };
  for (const { view } of candidates.slice(0, 8)) {
    const candidate = rate(view.yaw, view.pitch, true);
    if (candidate.score > best.score) best = candidate;
  }
  const { yaw, pitch } = best.view;
  for (const x of [-.105, 0, .105]) {
    for (const y of [-.065, 0, .065]) {
      if (x === 0 && y === 0) continue;
      const candidate = rate(yaw + x, clamp(pitch + y, .04, .68), true);
      if (candidate.score > best.score) best = candidate;
    }
  }
  const view = best.view;
  const { left, right, top, bottom } = renderer.projectedBounds(projectionFor(view).project, 0, model.length);
  view.zoom = Math.min(1.85, (viewWidth - 72) / (right - left), (viewHeight - 60) / (bottom - top));
  view.offsetX = (viewWidth - left - right) / 2;
  view.offsetY = (viewHeight - top - bottom) / 2;
  return view;
}
