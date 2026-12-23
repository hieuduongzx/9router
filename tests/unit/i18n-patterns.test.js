import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { createPatternTranslator } from "@/i18n/patterns.js";

const vi = JSON.parse(fs.readFileSync(new URL("../../public/i18n/literals/vi.json", import.meta.url), "utf8"));
const translate = createPatternTranslator(vi);

describe("translations of text built around a value", () => {
  it.each([
    ["82 requests, 443.7K tokens", "82 request, 443.7K token"],
    ["Anthropic, 27 requests, 141.2K tokens", "Anthropic, 27 request, 141.2K token"],
    ["Half finish within 6.7s, 95% within 16.3s", "Một nửa xong trong 6.7s, 95% xong trong 16.3s"],
    ["minh.demo has no balance left", "minh.demo đã hết số dư"],
    ["3 of 3 accounts", "3/3 tài khoản"],
    ["an.demo has $0.42 left", "an.demo còn $0.42"],
    ["Too many failed attempts. Try again in 30s.", "Sai quá nhiều lần. Thử lại sau 30s."],
    ["Factory Droid settings applied successfully!", "Đã áp dụng cài đặt Factory Droid!"],
    ["Cline CLI is not installed", "Chưa cài Cline CLI"],
    ["DeepSeek, 1 request, 3.9K tokens", "DeepSeek, 1 request, 3.9K token"],
    ["DeepSeek authentication failed. Check the API key.", "DeepSeek từ chối API key. Hãy kiểm tra lại key."],
  ])("translates %j", (source, expected) => expect(translate(source)).toBe(expected));

  it("leaves names and unknown text alone", () => {
    for (const text of ["All providers of mine", "claude-opus-5-6", "Off peak", "gpt-5.4 models"]) expect(translate(text)).toBeNull();
  });

  it("translates a value that has its own entry", () => {
    expect(createPatternTranslator({ "Failed: {}": "Lỗi: {}", Timeout: "Quá giờ" })("Failed: Timeout")).toBe("Lỗi: Quá giờ");
  });

  it("names the reasoning levels, not the balance state", () => {
    expect([vi.Low, vi.Medium, vi.High]).toEqual(["Thấp", "Vừa", "Cao"]);
  });

  it("keeps the same placeholders in every Vietnamese entry", () => {
    const slots = (text) => text.match(/\{n?\}/g) || [];
    for (const [source, target] of Object.entries(vi)) expect(slots(target), source).toEqual(slots(source));
  });
});
