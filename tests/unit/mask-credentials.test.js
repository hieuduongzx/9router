import { describe, expect, it } from "vitest";
import { maskProviderRequest } from "@/lib/maskCredentials.js";

const credentials = {
  apiKey: "sk-live-1234567890",
  accessToken: "ya29.access/token+value",
  projectId: "my-project-id",
  providerSpecificData: { sessionCookie: "sid=abcdef123456", region: "us-east-1" },
};

describe("maskProviderRequest", () => {
  it("hides secret headers by name and keeps the scheme", () => {
    const { headers } = maskProviderRequest({
      url: "https://api.example.com/v1",
      headers: { Authorization: `Bearer ${credentials.apiKey}`, "x-api-key": "anything", "Content-Type": "application/json" },
    }, credentials);
    expect(headers).toEqual({ Authorization: "Bearer [hidden]", "x-api-key": "[hidden]", "Content-Type": "application/json" });
  });

  it("hides a credential sent under an unusual header name", () => {
    const { headers } = maskProviderRequest({ url: "", headers: { "x-custom": `v=${credentials.providerSpecificData.sessionCookie}` } }, credentials);
    expect(headers["x-custom"]).toBe("v=[hidden]");
  });

  it("hides keys in the address, encoded or not, and keeps the rest", () => {
    const { url } = maskProviderRequest({
      url: `https://user:pass@api.example.com/${encodeURIComponent(credentials.accessToken)}/my-project-id?alt=sse&key=short`,
      headers: {},
    }, credentials);
    expect(url).toBe("https://[hidden]@api.example.com/[hidden]/my-project-id?alt=sse&key=[hidden]");
  });

  it("copes with missing input", () => {
    expect(maskProviderRequest({}, null)).toEqual({ url: "", headers: {} });
  });
});
