const NUMBER = "([+-]?\\$?\\d[\\d.,]*(?:\\s?(?:[KMB%]|ms|s|m|h|d)(?![a-z]))?)";
const ANY = "(.+?)";
const MAX_CACHED = 2000;

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function compile(source, target) {
  const parts = source.split(/(\{n?\})/);
  const body = parts.map((part) => (part === "{n}" ? NUMBER : part === "{}" ? ANY : escape(part))).join("");
  return {
    regex: new RegExp(`^${body}$`),
    target: target.split(/\{n?\}/),
    // The entry with the most fixed text is the most specific one.
    weight: source.replace(/\{n?\}/g, "").length,
  };
}

/**
 * Translations for text built around a value. `"{n} requests"` matches a number and
 * `"{} is off"` matches anything; values keep their order in the translation. A value
 * that has its own entry ("Last 24 hours") is translated too.
 */
export function createPatternTranslator(map) {
  const patterns = Object.entries(map)
    .filter(([source]) => /\{n?\}/.test(source))
    .map(([source, target]) => compile(source, target))
    .sort((a, b) => b.weight - a.weight);
  const cache = new Map();

  return (text) => {
    if (cache.has(text)) return cache.get(text);
    let result = null;
    for (const { regex, target } of patterns) {
      const match = regex.exec(text);
      if (!match) continue;
      result = target.reduce((out, part, index) => out + (map[match[index]] || match[index]) + part);
      break;
    }
    if (cache.size >= MAX_CACHED) cache.clear();
    cache.set(text, result);
    return result;
  };
}
