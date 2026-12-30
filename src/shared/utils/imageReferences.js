import { MAX_IMAGE_BYTES } from "open-sse/config/mediaConfig.js";

export const MAX_REFERENCES = 4;
export const MAX_REFERENCE_TOTAL = MAX_IMAGE_BYTES * 2;
export const REFERENCE_TYPES = ["image/png", "image/jpeg", "image/webp"];
export const INVALID_REFERENCE = "Use a valid PNG, JPEG or WebP image.";

// Use neutral, predictable filenames everywhere outside the file picker.
export function referenceName(index, type) {
  const extension = type === "image/jpeg" ? "jpg" : type === "image/webp" ? "webp" : "png";
  return `image-${index + 1}.${extension}`;
}

export function referenceLimitError(files) {
  if (files.length > MAX_REFERENCES) return "You can attach up to 4 images.";
  if (files.some((file) => file.size > MAX_IMAGE_BYTES)) return "Each image must be 10 MB or smaller.";
  if (files.reduce((total, file) => total + file.size, 0) > MAX_REFERENCE_TOTAL) {
    return "The combined size of the images must be 20 MB or smaller.";
  }
  return null;
}

export function referenceMime(bytes) {
  const header = String.fromCharCode(...bytes.subarray(0, 12));
  if (header.startsWith("\x89PNG\r\n\x1a\n")) return "image/png";
  if (header.startsWith("\xff\xd8\xff")) return "image/jpeg";
  if (header.startsWith("RIFF") && header.slice(8) === "WEBP") return "image/webp";
  return null;
}
