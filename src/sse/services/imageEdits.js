import {
  INVALID_REFERENCE, MAX_REFERENCE_TOTAL, MAX_REFERENCES,
  referenceLimitError, referenceMime,
} from "@/shared/utils/imageReferences.js";

const MAX_FIELDS = 128 * 1024;
const MISSING_IMAGE = "Attach at least one image to edit.";
const tooLarge = (error = "The uploaded images are too large.") => ({ error, status: 413 });
const invalid = (error = INVALID_REFERENCE) => ({ error, status: 400 });

// Only inline raster images. No server-side fetch or forwarding of remote URLs.
export function validateInlineImages(images) {
  if (!images.length) return invalid(MISSING_IMAGE);
  if (images.length > MAX_REFERENCES) return tooLarge("You can attach up to 4 images.");
  const sizes = [];
  for (const url of images) {
    if (typeof url !== "string") return invalid();
    const prefix = /^data:(image\/(?:png|jpeg|webp));base64,/.exec(url);
    if (!prefix) return invalid("Use a base64 PNG, JPEG or WebP data URL for image_url.");
    const data = url.slice(prefix[0].length);
    const size = Buffer.byteLength(data, "base64");
    sizes.push({ size });
    const limit = referenceLimitError(sizes);
    if (limit) return tooLarge(limit);
    if (!data.length || data.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)
      || referenceMime(Buffer.from(data.slice(0, 16), "base64")) !== prefix[1]) return invalid();
  }
  return { images };
}

// Chat and multipart edits have the same output controls. Never pass through
// arbitrary fields, client filenames or an unsupported mask to the provider.
export function imageOptions(body, model, prompt) {
  if (body.n != null && body.n !== 1) return invalid("Only one output image is supported (n = 1).");
  if (body.mask != null) return invalid("Mask editing is not supported.");
  const image = { model, prompt, n: 1 };
  if (body.size != null) {
    if (typeof body.size !== "string" || !/^(auto|[1-9]\d{1,4}x[1-9]\d{1,4})$/.test(body.size)) {
      return invalid("Use auto or a size such as 1024x1024.");
    }
    image.size = body.size;
  }
  if (body.quality != null) {
    if (!["auto", "low", "medium", "high"].includes(body.quality)) return invalid("Invalid image quality.");
    image.quality = body.quality;
  }
  if (body.output_format != null) {
    if (!["png", "jpeg", "webp"].includes(body.output_format)) return invalid("Use png, jpeg or webp for output_format.");
    image.output_format = body.output_format;
  }
  return { image };
}

async function multipart(response) {
  const form = await response.formData();
  const fields = Object.create(null);
  const files = [];
  for (const [key, value] of form) {
    if (key === "mask") return invalid("Mask editing is not supported.");
    if (/^image(?:\[\d*\])?$/.test(key)) {
      if (typeof value === "string" || !value.size) return invalid();
      files.push(value);
    } else if (typeof value !== "string") {
      return invalid("Use the image field to upload files.");
    } else {
      fields[key] = value;
    }
  }
  if (!files.length) return invalid(MISSING_IMAGE);
  const limit = referenceLimitError(files);
  if (limit) return tooLarge(limit);
  const images = [];
  for (const file of files) {
    const bytes = Buffer.from(await file.arrayBuffer());
    const mime = referenceMime(bytes);
    if (!mime || (file.type && file.type !== "application/octet-stream" && file.type !== mime)) {
      return { error: INVALID_REFERENCE, status: 415 };
    }
    images.push(`data:${mime};base64,${bytes.toString("base64")}`);
  }
  if (fields.n === "1") fields.n = 1;
  return { fields, images };
}

export async function readImageEdit(request) {
  const type = request.headers.get("content-type") || "";
  const isForm = /^multipart\/form-data\b/i.test(type);
  if (!isForm && !/^application\/json\b/i.test(type)) return { error: "Use multipart/form-data or JSON.", status: 415 };
  // Enforce the bound for chunked uploads as well as fixed-length bodies.
  const maxBytes = Math.ceil(MAX_REFERENCE_TOTAL * (isForm ? 1 : 4 / 3)) + MAX_FIELDS;
  if (Number(request.headers.get("content-length")) > maxBytes) return tooLarge();
  let received = 0;
  try {
    const stream = request.body.pipeThrough(new TransformStream({
      transform(chunk, controller) {
        received += chunk.byteLength;
        if (received > maxBytes) throw new Error("Upload too large");
        controller.enqueue(chunk);
      },
    }));
    const response = new Response(stream, { headers: { "Content-Type": type } });
    let fields, images;
    if (isForm) {
      const parsed = await multipart(response);
      if (parsed.error) return parsed;
      ({ fields, images } = parsed);
    } else {
      fields = await response.json();
      const refs = fields.images ?? fields.image ?? [];
      const parsed = validateInlineImages((Array.isArray(refs) ? refs : [refs]).map((item) => item?.image_url ?? item));
      if (parsed.error) return parsed;
      images = parsed.images;
    }
    if (typeof fields.prompt !== "string" || !fields.prompt.trim()) return invalid("Missing required field: prompt");
    const options = imageOptions(fields, fields.model, fields.prompt.trim());
    if (options.error) return options;
    return { image: { ...options.image, images } };
  } catch {
    return received > maxBytes ? tooLarge() : invalid("Invalid image edit request.");
  }
}
