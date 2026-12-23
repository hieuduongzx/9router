import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getPageMeta } from "@/shared/constants/pageMeta.js";

const NODE = { ELEMENT_NODE: 1, TEXT_NODE: 3, COMMENT_NODE: 8 };
const comment = (data) => ({ nodeType: 8, data });
const element = (tagName, hydrated) => ({ nodeType: 1, tagName, ...(hydrated ? { __reactFiber$abc: {} } : {}) });
const siblings = (...nodes) => nodes.map((node, index) => Object.assign(node, { nextSibling: nodes[index + 1] || null }));

describe("translation waits for React to hydrate <Suspense> content", () => {
  let comments;
  let hasPendingHydration;
  beforeEach(async () => {
    comments = [];
    vi.stubGlobal("Node", NODE);
    vi.stubGlobal("NodeFilter", { SHOW_COMMENT: 128 });
    vi.stubGlobal("document", { createTreeWalker: () => { const rest = [...comments]; return { nextNode: () => rest.shift() || null }; } });
    ({ hasPendingHydration } = await import("@/i18n/runtime.js"));
  });
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ["no boundaries", [], false],
    ["a boundary React has not reached", siblings(comment("$"), element("DIV", false), comment("/$")), true],
    ["a boundary React is halfway through", siblings(comment("$"), element("DIV", true), element("DIV", false), comment("/$")), true],
    ["a boundary that is still streaming", siblings(comment("$?")), true],
    ["a hydrated boundary followed by other content", siblings(comment("$"), element("DIV", true), comment("/$"), element("DIV", false)), false],
    ["an empty boundary", siblings(comment("$"), comment("/$"), element("DIV", false)), false],
    ["a boundary with only a script", siblings(comment("$"), element("SCRIPT", false), comment("/$")), false],
  ])("%s", (_name, nodes, expected) => {
    comments = nodes.filter((node) => node.nodeType === NODE.COMMENT_NODE);
    expect(hasPendingHydration({})).toBe(expected);
  });
});

it("does not look for the logo of a provider called new", () => {
  expect(getPageMeta("/admin/providers/new").breadcrumbs).toEqual([{ label: "Providers", href: "/admin/providers" }, { label: "Add" }]);
  expect(getPageMeta("/admin/providers/openai").title).toBe("OpenAI");
});

it("marks tool names so that Continue is not translated", () => {
  expect(getPageMeta("/admin/cli-tools/continue")).toMatchObject({ title: "Continue", titleIsName: true });
});
