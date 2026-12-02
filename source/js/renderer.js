import { motionScale, paperBackground, viewWidth, viewHeight } from "./config.js";
import { clamp, cross, dot, rgb } from "./math.js";

export const cameraDistance = 8;

export function projectionFor({ yaw, pitch, zoom, offsetX, offsetY }) {
  const sinYaw = Math.sin(yaw);
  const cosYaw = Math.cos(yaw);
  const cosPitch = Math.cos(pitch);
  const forward = [sinYaw * cosPitch, Math.sin(pitch), cosYaw * cosPitch];
  const right = [cosYaw, 0, -sinYaw];
  const up = cross(forward, right);
  const focal = 758 * zoom;
  const originX = viewWidth / 2 + offsetX * zoom;
  const originY = viewHeight / 2 + offsetY * zoom;
  const project = (point, output) => {
    const [x, y, z] = point;
    const height = y - 1.13;
    const depth = x * forward[0] + height * forward[1] + z * forward[2];
    const factor = focal / (cameraDistance - depth);
    output.depth = depth;
    output.factor = factor;
    output.x = originX + (x * right[0] + z * right[2]) * factor;
    output.y = originY - (x * up[0] + height * up[1] + z * up[2]) * factor;
  };
  return { forward, right, up, focal, project };
}

export function createRenderer(context, typeface, { paperVertices, paperPanels }) {
  let model = [];
  const glyphProjections = [];
  const visible = [];
  let paperProjections = [];
  const depthWidth = Math.ceil(viewWidth / 2);
  const depthHeight = Math.ceil(viewHeight / 2);
  const paperDepth = new Float32Array(depthWidth * depthHeight);
  const spriteWidth = 44;
  const spriteHeight = 64;
  const spriteFontSize = 56;
  const glyphFontSize = 100;
  const glyphStyles = [[400, 0], [400, 1.15], [700, 0], [700, 1.45], [700, 2.9], [700, 4.15]]
    .map(([weight, outline]) => ({
      font: weight + " " + glyphFontSize + "px " + typeface,
      spriteFont: weight + " " + spriteFontSize + "px " + typeface,
      outline,
    }));
  const spriteCanvas = document.createElement("canvas");
  spriteCanvas.width = spriteWidth;
  spriteCanvas.height = spriteHeight;
  const spriteContext = spriteCanvas.getContext("2d", { willReadFrequently: true });
  spriteContext.textAlign = "center";
  spriteContext.textBaseline = "middle";
  spriteContext.lineJoin = "round";
  const sprites = new Map();
  const motionWidth = viewWidth * motionScale;
  const motionHeight = viewHeight * motionScale;
  const motionImage = context.createImageData(motionWidth, motionHeight);
  const motionBackground = new Uint8ClampedArray(motionImage.data.length);
  const [backgroundRed, backgroundGreen, backgroundBlue] = rgb(paperBackground);
  for (let i = 0; i < motionBackground.length; i += 4) {
    motionBackground[i] = backgroundRed;
    motionBackground[i + 1] = backgroundGreen;
    motionBackground[i + 2] = backgroundBlue;
    motionBackground[i + 3] = 255;
  }

  function glyphSprite(mark, styleIndex) {
    const key = styleIndex + ":" + mark;
    if (sprites.has(key)) return sprites.get(key);
    const style = glyphStyles[styleIndex];
    spriteContext.clearRect(0, 0, spriteWidth, spriteHeight);
    spriteContext.font = style.spriteFont;
    if (style.outline) {
      spriteContext.lineWidth = style.outline * spriteFontSize / glyphFontSize;
      spriteContext.strokeText(mark, spriteWidth / 2, spriteHeight / 2);
    }
    spriteContext.fillText(mark, spriteWidth / 2, spriteHeight / 2);
    const { data } = spriteContext.getImageData(0, 0, spriteWidth, spriteHeight);
    let left = spriteWidth, top = spriteHeight, right = 0, bottom = 0;
    for (let y = 0; y < spriteHeight; y++) {
      for (let x = 0; x < spriteWidth; x++) {
        if (!data[(y * spriteWidth + x) * 4 + 3]) continue;
        left = Math.min(left, x);
        right = Math.max(right, x + 1);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y + 1);
      }
    }
    const width = right - left;
    const height = bottom - top;
    const mask = new Uint8Array(width * height);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        mask[y * width + x] = data[((top + y) * spriteWidth + left + x) * 4 + 3];
      }
    }
    const sprite = { mask, width, height, left: left - spriteWidth / 2, top: top - spriteHeight / 2 };
    sprites.set(key, sprite);
    return sprite;
  }

  // Blend the small cached glyphs into one image during gestures. This avoids
  // asking the canvas to rasterize and composite thousands of transformed draws.
  function paintMotionGlyph(item, a, b, c, d, x, y) {
    const { mask, width, height, left, top } = item.sprite;
    const determinant = a * d - b * c;
    if (Math.abs(determinant) < .00001) return;
    const originX = x + a * left + c * top;
    const originY = y + b * left + d * top;
    const dx = a * width, dy = b * width;
    const ex = c * height, ey = d * height;
    const minX = Math.max(0, Math.floor(originX + Math.min(0, dx) + Math.min(0, ex)));
    const minY = Math.max(0, Math.floor(originY + Math.min(0, dy) + Math.min(0, ey)));
    const maxX = Math.min(motionWidth, Math.ceil(originX + Math.max(0, dx) + Math.max(0, ex)));
    const maxY = Math.min(motionHeight, Math.ceil(originY + Math.max(0, dy) + Math.max(0, ey)));
    const stepU = d / determinant;
    const stepV = -b / determinant;
    const rowU = -c / determinant;
    const rowV = a / determinant;
    const [red, green, blue] = item.channels;
    const opacity = item.opacity * (256 / 255);
    const pixels = motionImage.data;
    const startX = minX + .5 - originX;
    for (let py = minY; py < maxY; py++) {
      const startY = py + .5 - originY;
      let u = startX * stepU + startY * rowU;
      let v = startX * stepV + startY * rowV;
      let offset = (py * motionWidth + minX) * 4;
      for (let px = minX; px < maxX; px++, u += stepU, v += stepV, offset += 4) {
        if (u < 0 || u >= width || v < 0 || v >= height) continue;
        const alpha = (mask[(v | 0) * width + (u | 0)] * opacity + .5) | 0;
        if (!alpha) continue;
        const remaining = 256 - alpha;
        pixels[offset] = (red * alpha + pixels[offset] * remaining + 128) >> 8;
        pixels[offset + 1] = (green * alpha + pixels[offset + 1] * remaining + 128) >> 8;
        pixels[offset + 2] = (blue * alpha + pixels[offset + 2] * remaining + 128) >> 8;
      }
    }
  }

  // The paper's empty spaces stay cream, but its folds occlude glyphs behind them.
  // Rasterize only depth here. The visible artwork is drawn entirely with characters.
  function recordPaperDepth(project) {
    paperDepth.fill(0);
    function triangle(a, b, c) {
      const area = (b.y - c.y) * (a.x - c.x) + (c.x - b.x) * (a.y - c.y);
      if (Math.abs(area) < .001) return;
      const left = Math.max(0, Math.floor(Math.min(a.x, b.x, c.x) / 2));
      const right = Math.min(depthWidth - 1, Math.floor(Math.max(a.x, b.x, c.x) / 2));
      const top = Math.max(0, Math.floor(Math.min(a.y, b.y, c.y) / 2));
      const bottom = Math.min(depthHeight - 1, Math.floor(Math.max(a.y, b.y, c.y) / 2));
      const ux = (b.y - c.y) / area;
      const uy = (c.x - b.x) / area;
      const vx = (c.y - a.y) / area;
      const vy = (a.x - c.x) / area;
      for (let y = top; y <= bottom; y++) {
        for (let x = left; x <= right; x++) {
          const sx = x * 2 + 1 - c.x;
          const sy = y * 2 + 1 - c.y;
          const u = ux * sx + uy * sy;
          const v = vx * sx + vy * sy;
          const w = 1 - u - v;
          if (u < 0 || v < 0 || w < 0) continue;
          const index = y * depthWidth + x;
          const factor = u * a.factor + v * b.factor + w * c.factor;
          if (factor > paperDepth[index]) paperDepth[index] = factor;
        }
      }
    }
    paperVertices.forEach((point, index) => project(point, paperProjections[index]));
    for (const panel of paperPanels) {
      const a = paperProjections[panel[0]];
      const b = paperProjections[panel[1]];
      const c = paperProjections[panel[2]];
      const d = paperProjections[panel[3]];
      triangle(a, b, c);
      triangle(a, c, d);
    }
  }

  const byDepth = (a, b) => a.depth - b.depth;

  function hiddenByPaper(x, y, depth, factor, focal) {
    if (x < 0 || x >= viewWidth || y < 0 || y >= viewHeight) return false;
    const front = paperDepth[Math.floor(y / 2) * depthWidth + Math.floor(x / 2)];
    return front > factor && cameraDistance - depth - focal / front > .075;
  }

  function projectedBounds(project, start, end) {
    let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity, depth = 0;
    const point = {};
    for (let i = start; i < end; i++) {
      const glyph = model[i];
      project(glyph.p, point);
      const pad = glyph.size * point.factor * .69;
      left = Math.min(left, point.x - pad);
      right = Math.max(right, point.x + pad);
      top = Math.min(top, point.y - pad);
      bottom = Math.max(bottom, point.y + pad);
      depth += point.depth;
    }
    return { left, right, top, bottom, depth: depth / (end - start) };
  }

  function drawBouquet(context, scale, view, transparent = false) {
    const { right, up, focal, project } = projectionFor(view);
    recordPaperDepth(project);
    visible.length = 0;
    // Keep hidden glyphs out of the sort and reuse the projection records.
    for (const entry of glyphProjections) {
      project(entry.item.p, entry);
      const { x, y, depth, factor } = entry;
      const size = factor * entry.item.size;
      if (x < -size || x > viewWidth + size || y < -size || y > viewHeight + size) continue;
      if (hiddenByPaper(x, y, depth, factor, focal)) continue;
      entry.size = size;
      visible.push(entry);
    }
    visible.sort(byDepth);

    const moving = scale === motionScale;
    let activeFont = "";
    if (moving) {
      motionImage.data.set(motionBackground);
    } else {
      context.setTransform(scale, 0, 0, scale, 0, 0);
      if (transparent) context.clearRect(0, 0, viewWidth, viewHeight);
      else {
        context.fillStyle = paperBackground;
        context.fillRect(0, 0, viewWidth, viewHeight);
      }
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.lineJoin = "round";
    }
    for (const entry of visible) {
      const { item, size, x, y } = entry;
      let a = 1, b = 0, c = 0, d = 1;
      if (item.right) {
        a = dot(item.right, right);
        b = -dot(item.right, up);
        c = -dot(item.up, right);
        d = dot(item.up, up);
        // Turn the back of each glyph toward the viewer so characters stay readable.
        if (a * d - b * c < 0) { a = -a; b = -b; }
        // Leave some weight on grazed edges so the contours stay visible at every angle.
        a = .82 * a + .18;
        b *= .82;
        c *= .82;
        d = .82 * d + .18;
      } else if (item.up) {
        c = -dot(item.up, right);
        d = dot(item.up, up);
        if (d < 0) { c = -c; d = -d; }
        const length = Math.sqrt(c * c + d * d);
        if (length > .05) {
          c /= length;
          d /= length;
          a = d;
          b = -c;
        }
      }
      const px = size * scale / (moving ? spriteFontSize : glyphFontSize);
      if (moving) {
        paintMotionGlyph(item, a * px, b * px, c * px, d * px, x * scale, y * scale);
      } else {
        context.setTransform(a * px, b * px, c * px, d * px, x * scale, y * scale);
        context.globalAlpha = item.opacity;
        const { font, outline } = item.glyphStyle;
        if (font !== activeFont) {
          context.font = font;
          activeFont = font;
        }
        if (outline) {
          context.strokeStyle = item.ink;
          context.lineWidth = outline;
          context.strokeText(item.mark, 0, 0);
        }
        context.fillStyle = item.ink;
        context.fillText(item.mark, 0, 0);
      }
    }
    if (moving) context.putImageData(motionImage, 0, 0);
    context.globalAlpha = 1;
  }

  function setScene(glyphs) {
    model = glyphs;
    glyphProjections.length = 0;
    for (const item of model) glyphProjections.push({ item, x: 0, y: 0, depth: 0, factor: 0, size: 0 });
    paperProjections = paperVertices.map(() => ({ x: 0, y: 0, depth: 0, factor: 0 }));
  }

  function setWeights(weights) {
    for (const item of model) {
      const index = clamp(weights[item.element] + item.weightBias, 0, glyphStyles.length - 1);
      item.glyphStyle = glyphStyles[index];
      item.sprite = glyphSprite(item.mark, index);
    }
  }

  return { drawBouquet, setScene, setWeights, visible, recordPaperDepth, hiddenByPaper, projectedBounds };
}
