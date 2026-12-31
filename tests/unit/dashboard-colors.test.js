import { readFileSync } from "node:fs";
import { parse } from "postcss";
import { describe, expect, it } from "vitest";
import { ADMIN_NAV_GROUPS, DASHBOARD_NAV_GROUPS, flattenNavForPalette } from "../../src/shared/constants/dashboardNav.js";
import { CHART_COLORS, CHART_OTHER, CHART_RAMP } from "../../src/shared/utils/chartTheme.js";

const css = parse(readFileSync(new URL("../../src/app/globals.css", import.meta.url), "utf8"));

// Resolve the aliases as well as the metric names. Different chip names can
// still point to the same chart colour.
function palette(dark) {
  const values = new Map();
  css.walkRules((rule) => {
    if (rule.selector !== ":root" && !(dark && rule.selector === ".dark")) return;
    rule.walkDecls(/^--/, ({ prop, value }) => values.set(prop, value));
  });
  function resolve(value, seen = new Set()) {
    const name = /^var\((--[\w-]+)\)$/.exec(value)?.[1];
    if (!name) return value;
    if (!values.has(name) || seen.has(name)) throw Error(`Invalid colour reference ${name}`);
    return resolve(values.get(name), seen.add(name));
  }
  return (value) => resolve(value);
}

describe.each(["light", "dark"])("%s dashboard colours", (mode) => {
  const color = palette(mode === "dark");
  it("keeps surfaces, labels and primary controls neutral", () => {
    for (const name of ["canvas", "background", "card", "popover", "foreground", "primary", "accent"]) {
      expect(color(`var(--${name})`)).toMatch(/^oklch\([\d.]+ 0 0\)$/);
    }
  });

  it("separates all data categories and leaves Other neutral", () => {
    const categories = CHART_RAMP.map(color);
    expect(new Set(categories).size).toBe(categories.length);
    expect(categories).not.toContain(color(CHART_OTHER));
    expect(color(CHART_OTHER)).toBe(color("var(--muted-foreground)"));
    const { requests, cost, tokens, images, failed, limited, succeeded, input, output } = CHART_COLORS;
    expect(new Set([requests, cost, tokens, images, failed, limited, succeeded].map(color)).size).toBe(7);
    expect(color(input)).not.toBe(color(output));
    expect(color(failed)).toBe(color("var(--chart-error)"));
  });
});

it("leaves navigation icons neutral in both panels and command search", () => {
  for (const groups of [ADMIN_NAV_GROUPS, DASHBOARD_NAV_GROUPS]) {
    const items = groups.flatMap(({ items }) => items);
    const rows = flattenNavForPalette(groups);
    for (const item of [...items, ...rows]) {
      expect(item.icon).toBeDefined();
      expect(item).not.toHaveProperty("iconClass");
    }
  }
});

it("keeps light patches pale enough for ink text", () => {
  for (const [dark, low, high] of [[false, 0.95, 1], [true, 0.2, 0.3]]) {
    const color = palette(dark);
    for (const hue of ["blue", "orange", "violet", "teal", "pink", "green", "red"]) {
      const [lightness, chroma] = color(`var(--tint-${hue})`).slice(6, -1).split(" ").map(Number);
      expect(lightness).toBeGreaterThan(low);
      expect(lightness).toBeLessThan(high);
      expect(chroma).toBeLessThan(0.05);
    }
  }
});

it("softens large fills on white and keeps the pastel series bright in dark mode", () => {
  const light = palette(false);
  const dark = palette(true);
  expect(parseFloat(light("var(--chart-fill-strength)"))).toBeLessThan(100);
  expect(dark("var(--chart-fill-strength)")).toBe("100%");
  for (const series of CHART_RAMP) {
    const [lightness, chroma] = dark(series).slice(6, -1).split(" ").map(Number);
    expect(lightness).toBeGreaterThan(0.8);
    expect(chroma).toBeGreaterThan(0);
    expect(chroma).toBeLessThan(0.13);
  }
});
