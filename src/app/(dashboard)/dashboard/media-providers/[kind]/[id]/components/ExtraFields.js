"use client";

import { useId } from "react";
import PropTypes from "prop-types";
import { Upload } from "lucide-react";

import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { CheckField, Field, SelectField, TextField } from "./exampleShared";

/** Loads the file as a data: URL, which every image parameter accepts. */
function UploadButton({ onLoad }) {
  const id = useId();
  return (
    <Button asChild variant="outline">
      <label htmlFor={id} className="cursor-pointer focus-within:ring-[3px] focus-within:ring-ring/60">
        <Upload /> Upload
        <input
          id={id}
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (!file) return;
            const reader = new FileReader();
            reader.onload = () => onLoad(String(reader.result || ""));
            reader.readAsDataURL(file);
          }}
        />
      </label>
    </Button>
  );
}

UploadButton.propTypes = { onLoad: PropTypes.func.isRequired };

function previewSrc(value) {
  const text = String(value || "").trim();
  if (!text || /^(data:image\/|https?:\/\/)/i.test(text)) return text;
  return `data:image/png;base64,${text}`;
}

/** An image parameter: a URL or an uploaded file, with a preview of what will be sent. */
export function ImageField({ label, value, onChange, fallback = "" }) {
  const id = useId();
  const src = previewSrc(value || fallback);
  return (
    <Field label={label} htmlFor={id}>
      <div className="flex gap-2">
        <Input id={id} value={value} onChange={(event) => onChange(event.target.value)} placeholder={fallback || "https://example.com/source.png"} className="min-w-0 flex-1" />
        <UploadButton onLoad={onChange} />
      </div>
      {src ? (
        <img
          key={src}
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          onError={(event) => {
            event.currentTarget.style.display = "none";
          }}
          className="max-h-40 self-start rounded-lg border border-border object-contain"
        />
      ) : null}
    </Field>
  );
}

ImageField.propTypes = { label: PropTypes.string.isRequired, value: PropTypes.string, onChange: PropTypes.func.isRequired, fallback: PropTypes.string };

/** One optional request parameter from KIND_EXAMPLE_CONFIG. */
export default function ExtraField({ field, value, onChange }) {
  if (field.type === "select") return <SelectField label={field.label} value={value ?? ""} onChange={onChange} options={field.options || []} />;
  if (field.type === "boolean") return <CheckField label={field.label} checked={value === true} onChange={onChange} />;
  if (field.type === "image") return <ImageField label={field.label} value={value ?? ""} onChange={onChange} />;
  if (field.type === "number") {
    return (
      <TextField label={field.label} type="number" min={field.min} max={field.max} placeholder={field.placeholder} value={value ?? ""} onChange={(next) => onChange(next === "" ? "" : Number(next))} />
    );
  }
  return <TextField label={field.label} value={value ?? ""} onChange={onChange} placeholder={field.placeholder || "Optional"} />;
}

ExtraField.propTypes = { field: PropTypes.object.isRequired, value: PropTypes.any, onChange: PropTypes.func.isRequired };
