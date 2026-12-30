"use client";

import { useEffect, useRef } from "react";

// The waiting illustration has its own dawn palette. Quantise the light
// into a few steps so the water, hills and sky keep their pixel edges.
const DAWN = [
  [27, 39, 69], [41, 56, 96], [60, 80, 132], [79, 106, 163],
  [99, 131, 192], [122, 154, 216], [151, 175, 232], [184, 188, 241],
  [211, 194, 236], [241, 195, 214], [255, 202, 183], [255, 218, 182],
  [255, 232, 196], [255, 242, 211], [255, 249, 227], [255, 253, 243],
];
const LAKE = [
  [24, 46, 76], [32, 68, 97], [44, 91, 121], [55, 114, 145],
  [73, 140, 167], [96, 163, 183], [119, 185, 199], [145, 207, 209],
  [172, 224, 215], [209, 232, 215], [245, 223, 198], ...DAWN.slice(11),
];

// A small, original pixel version of the idle landscape. Draw one pixel per
// cell and let CSS scale it, keeping the work independent of display density.
function landscape(width, height) {
  const cells = [];
  const { sin, cos, abs, hypot } = Math;
  const horizon = Math.floor(height * 0.71);
  const unit = Math.min(width, height);
  let seed = 119;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let x = 0; x < width; x++) {
    const u = x / width;
    const far = height * (0.43 + 0.076 * sin(8 * u - 1.8) + 0.033 * cos(21 * u) + 0.018 * random());
    const middle = height * (0.55 + 0.081 * sin(5.9 * u - 1.6) + 0.014 * sin(20 * u) + 0.019 * random());
    const near = horizon - height * (0.27 * Math.pow(abs(2 * u - 1), 2) + 0.028 * (1 + sin(9 * u)));
    const tree = (0.01 + 0.07 * random()) * unit;
    for (let y = 0; y < height; y++) {
      const v = y / height;
      const sun = hypot(x - width * 0.665, y - height * 0.265) / unit;
      const grain = random();
      let shade = 29 + 180 * v + 68 * Math.exp(-6 * sun);
      let shimmer = 0;
      if (grain > 0.988 && y < far && sun > 0.17) {
        shade = 195;
        shimmer = 42;
      }
      if (sun < 0.114) shade = 255;
      if (y >= far) shade = 133 - 65 * (v - far / height);
      if (y >= middle) shade = 77 - 55 * (v - middle / height);
      if (y >= near - tree && (y >= near || abs(u - 0.5) > 0.17)) shade = 24;
      if (y >= horizon) {
        const reflection = Math.max(0, 1 - abs(u - 0.665 + 0.026 * sin(y * 12)) * 7);
        shade = 168 - (v - 0.71) * 310 + 28 * sin(0.43 * x + 8 * y);
        if (reflection > 0.4 && grain > 0.23) shade += 112 * reflection;
        shimmer = 18 + 32 * reflection;
        if (y - horizon < (horizon - near) * 0.46) shade = 30;
      }
      // Stagger the rising edge. The image builds once, then a quieter wave
      // refreshes it while the request is pending, without implying a percent.
      const delay = (1 - v) * 0.57 + u * 0.12 + 0.048 * sin(8 * u) + 0.3 * random();
      cells.push({ offset: (y * width + x) * 4, shade: Math.round(shade / 16 + grain - 0.5) * 16,
        palette: y >= horizon ? LAKE : DAWN, delay, shimmer, phase: x * 0.38 + y * 16 + grain });
    }
  }
  return cells;
}

export default function PixelFill({ ratio }) {
  const ref = useRef(null);
  const width = Math.round(78 * Math.min(1, ratio));
  const height = Math.round(78 / Math.max(1, ratio));

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const cells = landscape(width, height);
    const frame = ctx.createImageData(width, height);
    const pixels = frame.data;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const started = performance.now();
    let raf;
    let last = -100;
    const paint = (now) => {
      const elapsed = (now - started) / 1000;
      const fill = motion.matches ? 2 : 0.12 + elapsed / 5.2;
      const sweep = motion.matches || elapsed < 5.2 ? -1 : ((elapsed - 5.2) % 5.8) / 4.4;
      for (const { offset, shade, palette, delay, shimmer, phase } of cells) {
        const age = fill - delay;
        const glow = Math.max(0, 1 - Math.abs(sweep - delay) * 10);
        const wave = motion.matches ? 0 : shimmer * Math.sin(phase + elapsed * 2);
        const value = shade + wave + glow * 68 + (age < 0.06 ? 54 : 0);
        const color = palette[Math.max(0, Math.min(15, Math.round(value / 16)))];
        pixels[offset] = color[0];
        pixels[offset + 1] = color[1];
        pixels[offset + 2] = color[2];
        pixels[offset + 3] = age < 0 ? 0 : Math.min(255, 110 + age * 1300);
      }
      ctx.putImageData(frame, 0, 0);
    };
    const tick = (now) => {
      if (now - last >= 65) {
        paint(now);
        last = now;
      }
      raf = requestAnimationFrame(tick);
    };
    const sync = () => {
      cancelAnimationFrame(raf);
      paint(performance.now());
      if (!motion.matches) raf = requestAnimationFrame(tick);
    };
    sync();
    motion.addEventListener("change", sync);
    return () => {
      cancelAnimationFrame(raf);
      motion.removeEventListener("change", sync);
    };
  }, [width, height]);

  return <canvas ref={ref} width={width} height={height} aria-hidden className="size-full [image-rendering:pixelated]" />;
}
