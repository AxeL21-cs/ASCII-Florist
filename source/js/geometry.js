import { defaultView, flowers, foliage, paperBackground } from "./config.js";
import { add, cross, dot, interpolate, light, mix, rgb, sub, tau, times, unit, vertical } from "./math.js";

// Positions in world space. Each row gives x (left/right), y (height), z (depth).
const starterLayout = [
  [-1.24, 2.22, .32], [-.59, 2.94, -.26], [.54, 2.5, -.34],
  [1.48, 2.32, .15], [.34, 1.91, .84], [-1.76, 2.56, -.48], [1.5, 2.91, -.70],
];
const fullLayout = [
  [-2.12, 2.15, .10], [-.96, 3.13, -.62], [.25, 2.54, -.97],
  [2.09, 2.23, .04], [-.74, 2.23, .38], [-2.14, 2.96, -.64],
  [1.68, 3.04, -.72], [-1.48, 1.62, .79], [1.31, 1.48, 1.06],
  [.37, 2.11, .55], [1.26, 2.54, -.17], [-.18, 1.49, 1.17],
].map(([x, y, z]) => {
  // Spread the packed bouquet across the default view while retaining actual depth.
  const cosine = Math.cos(defaultView.yaw);
  const sine = Math.sin(defaultView.yaw);
  return [x * cosine + z * sine, y, z * cosine - x * sine];
});

function bezier(a, b, c, d) {
  return t => interpolate(interpolate(interpolate(a, b, t), interpolate(b, c, t), t),
    interpolate(interpolate(b, c, t), interpolate(c, d, t), t), t);
}

function frame(origin, axis, size) {
  const normal = unit(axis);
  const across = unit(cross(vertical, normal));
  const up = cross(normal, across);
  const point = (x, y, depth) => add(add(add(origin, times(across, x * size)), times(up, y * size)), times(normal, depth * size));
  const polar = (radius, angle, depth) => point(radius * Math.cos(angle), radius * Math.sin(angle), depth);
  return { point, polar, across, up, normal };
}

export function createGeometry(state) {
  const bloomRegions = [];
  const paperVertices = [];
  const paperPanels = [];

  function glyph(output, p, mark, ink, size, right = null, up = null, normal = null, element = "flowers", weightBias = 0) {
    const opacity = normal ? .74 + .26 * Math.abs(dot(normal, light)) : 1;
    const channels = rgb(ink);
    output.push({ p, mark, ink, size, right, up, opacity, channels, element, weightBias });
  }

  function sampleCount(base, airy = .64, tight = 1.15, minimum = 2) {
    const spacing = state.spacing;
    const factor = 1 - spacing / 3 * (spacing < 0 ? tight - 1 : 1 - airy);
    return Math.max(minimum, Math.round(base * factor));
  }

  function stroke(output, path, count, marks, ink, size, element = "stems") {
    // Keep the endpoints and a closer interval along structural curves.
    count = sampleCount(count, .78, 1.12);
    for (let index = 0; index <= count; index++) {
      const t = index / count;
      const tangent = unit(sub(path(Math.min(1, t + .012)), path(Math.max(0, t - .012))));
      glyph(output, path(t), marks[index % marks.length], ink, size, null, tangent, null, element);
    }
  }

  function sunflower(type, point, polar, color, edge, nudge) {
    const petalTip = mix(color, edge, .58);
    for (const [radius, total] of [[.075, 6], [.15, 10], [.23, 15], [.30, 20]]) {
      const count = sampleCount(total, .62, 1.12);
      for (let seed = 0; seed < count; seed++) {
        const theta = tau * seed / count + radius * 17 + nudge * .19;
        type(polar(radius, theta, .22 - radius * radius * 1.22), seed % 3 ? "0" : "@", edge, .10);
      }
    }
    type(point(0, 0, .238), "@", edge, .185);
    const steps = sampleCount(5, .60, 1.16, 3);
    for (let petal = 0; petal < 14; petal++) {
      const theta = tau * petal / 14 + nudge * .28;
      const length = .33 + .035 * Math.sin(petal * 7);
      for (let step = 0; step <= steps; step++) {
        const t = step / steps;
        const radius = .285 + length * t;
        const curl = .12 + Math.sin(t * Math.PI) * .11 - t * (.12 + .07 * Math.sin(petal * 3));
        type(polar(radius, theta, curl), step === steps ? "^" : step % 2 ? "~" : "-", step === steps ? petalTip : color, .137);
        if (step === Math.round(steps * .4) || step === Math.round(steps * .7)) {
          const width = .13 * Math.sin(t * Math.PI);
          type(polar(radius, theta - width, curl - .025), "/", color, .112);
          type(polar(radius, theta + width, curl - .025), "\\", color, .112);
        }
      }
    }
  }

  function callaLily(output, basis, color, edge, scale) {
    const { point, polar, across, up, normal } = basis;
    const mouth = (theta, t) => {
      const bend = Math.sin(theta);
      const rim = .33 + .30 * Math.max(0, bend) ** 1.65 + .17 * Math.min(0, bend);
      const flare = .08 + (.30 + .045 * Math.cos(theta + .45)) * t ** 1.42;
      return add(polar(flare, theta, -.19 + t * (rim + .19)), times(across, t * t * .10 * scale));
    };
    const rows = sampleCount(9, .64, 1.15, 6);
    for (let row = 0; row <= rows; row++) {
      const t = row / rows;
      // A curled, asymmetric sheet opens toward the low side of the rim.
      const count = sampleCount(Math.round(7 + 23 * t), .69, 1.08);
      for (let col = 0; col <= count; col++) {
        const theta = -.98 + 5.79 * col / count + .33 * (1 - t);
        const acrossRim = unit(sub(mouth(theta + .015, t), mouth(theta - .015, t)));
        const rise = unit(sub(mouth(theta, t + .015), mouth(theta, Math.max(0, t - .015))));
        const seam = col === 0 || col === count || row === rows;
        const mark = seam ? (row === rows && col % 3 === 0 ? "~" : col % 2 ? "/" : "\\")
          : col % 4 < 2 ? "/" : col % 4 === 2 ? "\\" : ".";
        glyph(output, mouth(theta, t), mark, seam ? edge : color, (seam ? .139 : .115) * scale,
          acrossRim, rise, unit(cross(acrossRim, rise)));
      }
    }
    stroke(output, t => point(-.025 + t * .055, 0, -.13 + t * .46), 8, "|1", "#946426", .128 * scale, "flowers");
    glyph(output, point(.03, 0, .355), "0", "#75481c", .187 * scale, across, normal, up);
  }

  function orchid(type, point, color, edge, nudge) {
    const petals = [[.13, .54, .24], [Math.PI - .14, .56, .24], [Math.PI / 2, .57, .142],
      [-.58, .46, .117], [-2.57, .47, .117]];
    for (const [angle, length, width] of petals) {
      const theta = angle + nudge * .10;
      const cosine = Math.cos(theta);
      const sine = Math.sin(theta);
      const rows = sampleCount(6, .66, 1.16, 4);
      for (let row = 1; row <= rows; row++) {
        const t = row / rows;
        const spread = width * Math.sin(t * Math.PI) ** .75;
        const across = row === rows ? 0 : state.spacing >= 2 ? 1 : 2;
        for (let col = -across; col <= across; col++) {
          const offset = across ? col / across : 0;
          const r = .045 + length * t;
          const depth = .08 + .17 * Math.sin(t * Math.PI) - .13 * t - .10 * offset * offset;
          const petalEdge = Math.abs(col) === across;
          type(point(r * cosine - offset * spread * sine, r * sine + offset * spread * cosine, depth),
            petalEdge ? (col > 0 ? ")" : col < 0 ? "(" : "~") : col ? "." : "~",
            petalEdge ? edge : color, petalEdge ? .136 : .117);
        }
      }
    }
    const lipRows = sampleCount(6, .69, 1.16, 4);
    for (let row = 1; row <= lipRows; row++) {
      const t = row / lipRows;
      const halfWidth = .04 + .157 * Math.sin(t * Math.PI * .76);
      const columns = sampleCount(6, .65, 1.15);
      for (let col = 0; col <= columns; col++) {
        const offset = col * 2 / columns - 1;
        const lift = .15 + .33 * t + .032 * Math.cos(offset * Math.PI * 3) * t;
        type(point(offset * halfWidth, -.06 - t * .34 + .035 * offset ** 2, lift),
          row === lipRows || col === 0 || col === columns ? "~" : col % 2 ? "." : "*",
          row === lipRows ? edge : "#a6456e", .133);
      }
    }
    type(point(0, -.04, .31), "0", "#70421d", .195);
    type(point(0, .04, .27), "*", "#a87635", .133);
  }

  function babysBreath(output, basis, color, edge, nudge, scale) {
    const { point, polar, across, up } = basis;
    stroke(output, t => point(.035 * t, 0, -.22 + .71 * t), 14, "|", foliage.stem, .111 * scale);
    function cluster(center, phase) {
      glyph(output, center, "*", edge, .136 * scale);
      const count = sampleCount(6, .63, 1.15);
      for (let seed = 0; seed < count; seed++) {
        const theta = tau * seed / count + phase;
        const p = add(center, times(add(times(across, Math.cos(theta)), times(up, Math.sin(theta))), .072 * scale));
        const height = .033 * (seed % 3) * scale;
        glyph(output, add(p, [0, height, 0]), seed % 3 ? "." : "*", color, (seed % 3 ? .115 : .105) * scale);
      }
    }
    cluster(point(.035, 0, .51), 0);
    for (let branch = 0; branch < 6; branch++) {
      const theta = branch * 2.39996 + nudge * .6;
      const height = .21 + branch % 3 * .115;
      const reach = .32 + .13 * Math.sin(branch * 3 + .7);
      const start = point(0, 0, -.20 + branch * .048);
      const fork = polar(reach * .70, theta, height * .58);
      const tip = polar(reach, theta, height);
      stroke(output, bezier(start, polar(.13, theta, -.05), fork, tip), 9, "|/|", foliage.leaf, .105 * scale);
      cluster(tip, branch);
      const sprigTip = polar(reach * .92, theta + .33, height + .11);
      stroke(output, bezier(fork, interpolate(fork, sprigTip, .24), interpolate(fork, sprigTip, .75), sprigTip),
        5, "|/", foliage.leaf, .102 * scale);
      cluster(sprigTip, branch + 2);
    }
  }

  function bloomDirection(kind, x, nudge) {
    if (kind === "tulip" || kind === "calla") return [.14 + x * .15, .93, .45 + .12 * nudge];
    if (kind === "lavender" || kind === "breath") return [.10 + x * .12, 1, .07 + .05 * nudge];
    return [.20 + x * .24, .57 + .14 * nudge, .93];
  }

  function bloom(output, stem, basis, nudge, size) {
    const { kind } = stem;
    const color = stem.color || flowers[kind].color;
    const edge = stem.color ? mix(color, "#2e201c", .49) : flowers[kind].edge;
    const { point, polar, across, up, normal } = basis;
    const petalWash = mix(color, paperBackground, .19);
    const type = (position, mark, ink, height) => glyph(output, position, mark, ink, height * size, across, up, normal);

    if (kind === "sunflower") return sunflower(type, point, polar, color, edge, nudge);
    if (kind === "calla") return callaLily(output, basis, color, edge, size);
    if (kind === "orchid") return orchid(type, point, color, edge, nudge);
    if (kind === "breath") return babysBreath(output, basis, color, edge, nudge, size);

    if (kind === "rose") {
      // Nested, scalloped petal edges climb out of a rounded calyx and curl back at the tips.
      const rings = [[.14, .24, 8], [.24, .17, 12], [.35, .10, 17], [.46, .035, 22], [.37, -.085, 16], [.22, -.17, 10]];
      rings.forEach(([radius, height, total], ring) => {
        const count = sampleCount(total, .65, 1.14, 4);
        for (let step = 0; step < count; step++) {
          const theta = tau * step / count + ring * .28 + nudge * .19;
          const wave = Math.cos(theta * (ring < 3 ? 3 : 5) + ring);
          const shape = radius * (1 + wave * .14);
          const ruffle = height + wave * (.028 + ring * .003);
          const ink = ring < 2 || ring === 3 ? edge : ring === 4 ? petalWash : color;
          const char = Math.sin(theta + ring * .3) > 0 ? ")" : "(";
          type(polar(shape, theta, ruffle), step % 7 === 0 && ring > 1 ? "~" : char, ink, .13);
        }
      });
      type(point(0, 0, .32), "@", edge, .252);
      return;
    }

    if (kind === "tulip") {
      // Six individually cupped petals flare at the rim. The base narrows to the stem.
      const rows = sampleCount(5, .7, 1.18, 4);
      for (let petal = 0; petal < 6; petal++) {
        const theta = tau * petal / 6 + nudge * .25;
        const alternate = petal % 2 === 0 ? 1 : .89;
        for (let row = 0; row <= rows; row++) {
          const t = row / rows;
          const radius = .12 + .28 * Math.sin(t * 1.42);
          const width = .19 + .40 * Math.sin(Math.PI * t);
          for (let column = -2; column <= 2; column++) {
            const lip = row === rows;
            if (lip && Math.abs(column) === 2) continue;
            if (!lip && state.spacing >= 2 && Math.abs(column) === 1 && (state.spacing === 3 || row % 2)) continue;
            const offset = column / 2;
            const angle = theta + offset * width;
            const lift = -.23 + .67 * t * alternate + .11 * (1 - offset * offset) * t * t;
            const position = polar(radius - .07 * offset * offset * t, angle, lift);
            const around = add(times(across, -Math.sin(angle)), times(up, Math.cos(angle)));
            const char = column === -2 ? "/" : column === 2 ? "\\" : lip ? "^" : "()."[Math.abs(column)];
            const ink = lip || Math.abs(column) === 2 ? edge : column === 0 ? color : petalWash;
            glyph(output, position, char, ink, (lip ? .151 : .112) * size, around, normal, cross(around, normal));
          }
        }
      }
      for (let seed = 0; seed < 5; seed++) type(polar(.075, tau * seed / 5, .18), seed % 2 ? "1" : "0", "#70471e", .13);
      return;
    }

    if (kind === "daisy") {
      const steps = sampleCount(5, .60, 1.18, 3);
      for (let petal = 0; petal < 11; petal++) {
        const theta = tau * petal / 11 + nudge * .22;
        const length = .51 + .025 * Math.sin(petal * 2);
        for (let step = 0; step <= steps; step++) {
          const t = step / steps;
          const r = .15 + t * (length - .15);
          const height = .035 + Math.sin(t * Math.PI) * .077 - t * .085 + Math.sin(petal * 2) * .05 * t;
          const tip = step === steps;
          type(polar(r, theta, height), step % 3 === 0 || tip ? "*" : "-", tip ? edge : color, tip ? .15 : .133);
          if (step === Math.round(steps * .4) || (state.spacing < 2 && step === Math.round(steps * .8))) {
            for (const side of [-1, 1]) type(polar(r, theta + side * .10, height - .02), "*", color, .096);
          }
        }
      }
      const seeds = sampleCount(10);
      for (let seed = 0; seed < seeds; seed++) type(polar(.12, tau * seed / seeds, .09), seed % 2 ? "." : "0", color, .118);
      type(point(0, 0, .13), "0", edge, .244);
      return;
    }

    stroke(output, t => point(.04 * t * t, 0, -.05 + .91 * t), 15, "|", foliage.stem, .145);
    const seeds = sampleCount(4, .65, 1.16, 3);
    for (let tier = 0; tier < 7; tier++) {
      const height = tier * .123;
      const radius = .22 - tier * .024;
      for (let sprig = 0; sprig < 4; sprig++) {
        const theta = tau * sprig / 4 + tier * .71;
        const around = add(times(across, -Math.sin(theta)), times(up, Math.cos(theta)));
        const outward = cross(around, normal);
        for (let seed = 0; seed < seeds; seed++) {
          const sample = seed * 3 / (seeds - 1);
          const position = add(polar(radius + Math.sin(sample * 1.4) * .036, theta, height + sample * .024),
            times(around, (sample - 1.5) * .041 * size));
          glyph(output, position, "(01*)"[(seed + sprig) % 5], seed % 2 ? edge : color, .14 * size, around, normal, outward);
        }
      }
    }
  }

  function makeStems() {
    const output = [];
    bloomRegions.length = 0;
    const total = state.stems.length;
    const layout = total >= 8 ? fullLayout : total >= 4 ? starterLayout : [
      total === 1 ? [0, 2.65, .07] : [-.94, 2.45, .21], [.72, 2.88, -.27], [.66, 2.04, .65],
    ];
    const clusters = new Map();
    state.stems.forEach(({ groupId }, index) => {
      if (groupId === null) return;
      let cluster = clusters.get(groupId);
      if (!cluster) {
        cluster = { center: [0, 0, 0], count: 0, amount: 0 };
        clusters.set(groupId, cluster);
      }
      cluster.center = add(cluster.center, layout[index]);
      cluster.count++;
    });
    for (const [id, cluster] of clusters) {
      cluster.center = times(cluster.center, 1 / cluster.count);
      if (cluster.count > 1) cluster.amount = state.groups.get(id).amount / 100;
    }
    state.stems.forEach((stemRecord, index) => {
      const { kind, groupId, id, offset } = stemRecord;
      const original = layout[index];
      const cluster = clusters.get(groupId);
      // Each cluster uses the original slots, so repeated edits do not accumulate.
      const arranged = cluster?.amount
        ? original.map((value, axis) => value + (cluster.center[axis] - value) * cluster.amount * (axis === 1 ? .42 : .56))
        : original;
      const center = add(arranged, offset);
      const [x, y, z] = center;
      const root = [.10 * Math.sin(index * 2.4), 0, .10 * Math.cos(index * 2.4)];
      const stem = bezier(root, [x * .25, y * .31, z * .26], [x * .94, y * .63, z * .95], [x, y - .10, z - .07]);
      stroke(output, stem, Math.ceil(y * 18), "|||||1", foliage.stem, .153);
      const tails = bezier(root, [root[0], -.39, root[2]], [root[0] + x * .07, -.69, z * .18],
        [root[0] + arranged[0] * .13 + .07 * Math.sin(index), -1.09 - .16 * (index % 3), arranged[2] * .24]);
      stroke(output, tails, 23, "|||||/", foliage.stem, .145);

      const leafTotal = kind === "breath" ? 0 : total <= 5 ? 2 : 1;
      for (let leaf = 0; leaf < leafTotal; leaf++) {
        const start = stem(.54 + leaf * .22 + .06 * Math.sin(index * 4));
        const side = Math.sin(index * 2.8 + leaf * 3 + .7) > 0 ? 1 : -1;
        const spread = [.52 * side, .40 + leaf * .02, .29 * Math.cos(index + leaf)];
        const tip = add(start, spread);
        const middle = interpolate(start, tip, .60);
        const bend = [.07 * side, .16, .10 * (leaf ? 1 : -1)];
        const top = add(middle, bend);
        const bottom = sub(middle, times(bend, .67));
        stroke(output, bezier(start, top, add(top, times(spread, .2)), tip), 9, "~///", foliage.leaf, .132);
        stroke(output, bezier(start, bottom, add(bottom, times(spread, .2)), tip), 8, "~\\", foliage.leaf, .118);
        stroke(output, bezier(start, middle, middle, tip), 6, ".:.", foliage.soft, .111);
      }
      const size = total >= 8 ? .89 : 1;
      const nudge = Math.sin(index * 2.1);
      const basis = frame(center, bloomDirection(kind, arranged[0], nudge), size);
      const start = output.length;
      bloom(output, stemRecord, basis, nudge, size);
      for (let i = start; i < output.length; i++) {
        if (output[i].element === "flowers") output[i].stemId = id;
      }
      bloomRegions.push({ id, start, end: output.length, normal: basis.normal, kind });
    });
    return output;
  }

  function wrap(output) {
    const color = state.paper.color;
    const dark = mix(color, "#352d26", .62);
    const crease = mix(color, "#57483f", .36);
    const soft = mix(color, paperBackground, .34);
    const tint = mix(color, paperBackground, .57);
    const width = 1.02 + .083 * Math.min(state.stems.length, 10);
    const upper = (theta, t, overlap) => {
      const panel = .075 * Math.cos(theta * 5 + .9) + .04 * Math.sin(theta * 9);
      const radius = .16 + t * (width - .16) + t * (panel + overlap);
      const rim = 1.43 - .39 * Math.cos(theta - .18) + .15 * Math.sin(theta * 3 - .7);
      return [Math.sin(theta) * radius, t * rim, Math.cos(theta) * radius * .57];
    };
    const skirt = (theta, t, overlap) => {
      const radius = .14 + t * (.46 + .063 * Math.cos(theta * 5) + overlap);
      return [Math.sin(theta) * radius, -.03 - t * (.77 + .08 * Math.cos(theta * 3)), Math.cos(theta) * radius * .61];
    };

    function panel(surface, folds, rows, density) {
      folds.forEach(([start, end], index) => {
        const overlap = index === 1 ? .035 : 0;
        const edgeSamples = 16;
        const levels = 8;
        const firstVertex = paperVertices.length;
        const stride = edgeSamples + 1;
        for (let row = 0; row <= levels; row++) {
          const t = row / levels;
          for (let column = 0; column <= edgeSamples; column++) {
            paperVertices.push(surface(start + (end - start) * column / edgeSamples + .17 * (1 - t), t, overlap));
          }
        }
        for (let row = 0; row < levels; row++) {
          for (let column = 0; column < edgeSamples; column++) {
            const index = firstVertex + row * stride + column;
            paperPanels.push([index, index + 1, index + stride + 1, index + stride]);
          }
        }
        const sampleRows = sampleCount(rows, .72, 1.10);
        for (let row = 0; row <= sampleRows; row++) {
          const t = row / sampleRows;
          const steps = sampleCount(Math.round((end - start) * density * (.20 + .80 * t)), .68, 1.10, 3);
          for (let column = 0; column <= steps; column++) {
            const theta = start + (end - start) * column / steps + .17 * (1 - t);
            const p = surface(theta, t, overlap);
            const right = unit(sub(surface(theta + .015, t, overlap), surface(theta - .015, t, overlap)));
            const up = unit(sub(surface(theta, t + .015, overlap), surface(theta, t - .015, overlap)));
            const normal = unit(cross(right, up));
            const ripple = (column * 7 + row * 11 + index * 3) % 13;
            const atFold = column === 0 || column === steps;
            const rim = row === sampleRows;
            const atCrease = row > sampleRows * .22 && column === Math.round(steps * (.27 + .15 * t + (index % 2) * .17));
            const edge = rim || atFold;
            const diagonal = index % 2 ? "\\" : "/";
            const char = rim ? "-~_"[column % 3] : atFold || atCrease ? diagonal : (diagonal + "..:.'..:")[ripple % 9];
            const ink = edge ? dark : atCrease ? crease : ripple < 4 ? soft : tint;
            glyph(output, p, char, ink, edge ? .15 : atCrease ? .138 : .127,
              right, up, normal, "paper", edge || atCrease ? 1 : -1);
          }
        }
      });
    }
    panel(upper, [[-.17, 2.18], [2.09, 4.44], [4.33, tau - .07]], 19, 15);
    panel(skirt, [[-.19, 3.1], [3.0, tau - .10]], 10, 8);
  }

  function ribbon(output) {
    const ink = mix(state.ribbon.color, "#30231f", .34);
    const highlight = mix(state.ribbon.color, paperBackground, .33);
    const bow = state.style === "bow";
    const bandRows = bow ? 2 : 4;
    const bandSteps = sampleCount(24, .72, 1.14);
    const ribbonMark = (p, mark, size, color = ink, right = null, up = null, normal = null) => {
      glyph(output, p, mark, color, size, right, up, normal, "ribbon");
    };
    for (let row = 0; row < bandRows; row++) {
      for (let step = 0; step < bandSteps; step++) {
        const theta = tau * step / bandSteps;
        const normal = [Math.sin(theta), 0, Math.cos(theta)];
        ribbonMark([normal[0] * .24, .09 - row * .057, normal[2] * .18], "=", .123, ink,
          [normal[2], 0, -normal[0]], vertical, normal);
      }
    }
    const knotDepth = bow ? .358 : .275;
    ribbonMark([0, .05, knotDepth + .015], "X", bow ? .218 : .177);
    for (const side of [-1, 1]) {
      ribbonMark([side * .111, .05, knotDepth], side < 0 ? "[" : "]", bow ? .184 : .156);
    }
    if (bow) {
      ribbonMark([0, .147, knotDepth], "-", .162);
      ribbonMark([0, -.053, knotDepth], "_", .150);
    }

    for (const side of [-1, 1]) {
      if (bow) {
        const rise = side < 0 ? .09 : -.035;
        const outer = [side * .93, .24 + rise, side < 0 ? .47 : .57];
        const top = bezier([side * .108, .10, .35], [side * .38, .43 + rise, .54],
          [side * .93, .56 + rise, .36], outer);
        const bottom = bezier(outer, [side * .95, -.045 + rise, .61],
          [side * .47, -.098, .45], [side * .108, .014, .35]);
        const crease = bezier([side * .16, .028, .37], [side * .48, -.008 + rise, .48],
          [side * .76, .06 + rise, .57], [side * .85, .225 + rise, outer[2]]);
        stroke(output, top, 20, "||/||~", ink, .155, "ribbon");
        stroke(output, bottom, 17, "||\\||", ink, .153, "ribbon");
        stroke(output, crease, 12, ".:-", highlight, .130, "ribbon");
      }
      const length = bow ? (side < 0 ? .58 : .95) : .28;
      const tailEnd = bow ? (side < 0 ? -.73 : .53) : .40 * side;
      for (const edge of [-.05, .05]) {
        const tail = bezier([.05 * side + edge, -.02, knotDepth], [.15 * side + edge, -.15, .39],
          [tailEnd * .58 + edge, -length * .78, .55], [tailEnd + edge, -length, .36 + side * .14]);
        stroke(output, tail, Math.round(length * 22), edge < 0 ? "|/||" : "|\\||", ink, .14, "ribbon");
      }
      ribbonMark([tailEnd, -length + .045, .36 + side * .14], "v", .119, highlight);
    }
  }

  return { makeStems, wrap, ribbon, bloomRegions, paperVertices, paperPanels };
}
