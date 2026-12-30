import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  getProviderConnections: vi.fn(),
  getCombos: vi.fn(),
  getCustomModels: vi.fn(),
  getModelAliases: vi.fn(),
  getPublishedModels: vi.fn(),
  getPublishedImageEntries: vi.fn(),
}));

vi.mock("@/lib/localDb", () => db);
vi.mock("@/lib/playgroundImages.js", () => ({ getPublishedImageEntries: db.getPublishedImageEntries }));
vi.mock("@/lib/disabledModelsDb", () => ({ getDisabledModels: vi.fn(async () => ({})) }));

const { GET } = await import("../../src/app/api/v1/models/route.js");

describe("GET /v1/models published catalog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    db.getPublishedImageEntries.mockResolvedValue([]);
    db.getCombos.mockResolvedValue([
      {
        id: "published-combo",
        name: "claude-premium",
        kind: "llm",
        modelProvider: "Anthropic",
        models: ["cc/claude-sonnet-4-5", "cx/gpt-5.6-sol"],
        capabilityOverrides: { vision: false, audioInput: true },
      },
      {
        id: "private-combo",
        name: "internal-fallback",
        kind: "llm",
        modelProvider: "OpenAI",
        models: ["cx/gpt-5.6-sol"],
      },
    ]);
    db.getPublishedModels.mockResolvedValue([
      { comboId: "published-combo", createdAt: "2026-07-26T00:00:00.000Z" },
    ]);
  });

  it("returns only dashboard-published combos with the assigned owner", async () => {
    const response = await GET(new Request("http://localhost/v1/models"));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      object: "list",
      data: [
        expect.objectContaining({
          id: "claude-premium",
          object: "model",
          owned_by: "Anthropic",
          capabilities: expect.objectContaining({
            reasoning: true,
            vision: false,
            audioInput: true,
          }),
        }),
      ],
    });
    expect(db.getProviderConnections).not.toHaveBeenCalled();
    expect(db.getCustomModels).not.toHaveBeenCalled();
    expect(db.getModelAliases).not.toHaveBeenCalled();
  });

  it("uses image publication alone for reserved names, even with conflicting legacy combos", async () => {
    const id = "gpt-image-2.6-flare";
    const entries = [
      { id: "reserved", name: id, modelProvider: "OpenAI", models: ["cx/gpt-5.6-sol"] },
      { id: "image", name: "draw", modelProvider: "OpenAI", models: ["cx/" + id, "codex/gpt-image-2.6-sunburst"] },
    ];
    db.getCombos.mockResolvedValue(entries);
    db.getPublishedModels.mockResolvedValue(entries.map((combo) => ({ comboId: combo.id })));
    const result = await GET(new Request("http://localhost/v1/models"));
    expect(await result.json()).toEqual({ object: "list", data: [] });
    const published = { id, object: "model", owned_by: "OpenAI", kind: "image", capabilities: ["text2img"] };
    db.getPublishedImageEntries.mockResolvedValue([published]);
    const enabled = await GET(new Request("http://localhost/v1/models"));
    expect(await enabled.json()).toEqual({ object: "list", data: [published] });
  });
});
