import { describe, it, expect } from "vitest";
import { getDeactivatedProviderIds } from "@/shared/utils/connectionStatus.js";
import { buildModelGroups } from "@/shared/utils/selectableModels.js";

describe("getDeactivatedProviderIds", () => {
  it("identifies providers with connections where all are isActive === false", () => {
    const connections = [
      { provider: "openai-compatible-chat-1", name: "Conn 1", isActive: false },
      { provider: "openai-compatible-chat-1", name: "Conn 2", isActive: false },
      { provider: "gemini", name: "Gemini 1", isActive: false },
    ];
    const deactivated = getDeactivatedProviderIds(connections);
    expect(deactivated.has("openai-compatible-chat-1")).toBe(true);
    expect(deactivated.has("gemini")).toBe(true);
    expect(deactivated.size).toBe(2);
  });

  it("does not deactivate provider if at least one connection is active", () => {
    const connections = [
      { provider: "openai-compatible-chat-1", name: "Conn 1", isActive: false },
      { provider: "openai-compatible-chat-1", name: "Conn 2", isActive: true },
      { provider: "anthropic", name: "Anthropic 1", isActive: true },
    ];
    const deactivated = getDeactivatedProviderIds(connections);
    expect(deactivated.has("openai-compatible-chat-1")).toBe(false);
    expect(deactivated.has("anthropic")).toBe(false);
    expect(deactivated.size).toBe(0);
  });

  it("does not deactivate providers with 0 connections (e.g. keyless local Ollama)", () => {
    const connections = [
      { provider: "other-provider", name: "Other", isActive: false },
    ];
    const deactivated = getDeactivatedProviderIds(connections);
    // Provider not in connections array is not considered deactivated
    expect(deactivated.has("local-ollama-node")).toBe(false);
  });

  it("handles empty or null connections list safely", () => {
    expect(getDeactivatedProviderIds([]).size).toBe(0);
    expect(getDeactivatedProviderIds(null).size).toBe(0);
    expect(getDeactivatedProviderIds(undefined).size).toBe(0);
  });
});

// The picker's grouping lives in selectableModels, so these check what it offers.
describe("the model picker and deactivated providers", () => {
  const node = "openai-compatible-chat-1";
  const custom = {
    providerNodes: [{ id: node, name: "Local relay" }],
    customModels: [{ providerAlias: node, id: "llama", name: "Llama" }],
  };

  it("leaves out a provider whose accounts are all off", () => {
    const connections = [{ provider: "gemini", isActive: false }, { provider: "deepseek", isActive: true }];
    const groups = buildModelGroups({ connections, allConnections: connections });
    expect(groups).not.toHaveProperty("gemini");
    expect(groups).toHaveProperty("deepseek");
  });

  it("leaves out a compatible node whose accounts are all off", () => {
    expect(buildModelGroups({ ...custom, connections: [], allConnections: [{ provider: node, isActive: false }] })).not.toHaveProperty(node);
  });

  it("keeps a compatible node that has models but no account", () => {
    expect(buildModelGroups({ ...custom, connections: [], allConnections: [] })).toHaveProperty(node);
  });

  it("keeps a provider with one account still on", () => {
    const allConnections = [{ provider: "gemini", isActive: false }, { provider: "gemini", isActive: true }];
    expect(buildModelGroups({ connections: [allConnections[1]], allConnections })).toHaveProperty("gemini");
  });
});
