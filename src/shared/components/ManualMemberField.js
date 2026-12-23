"use client";

import { useState } from "react";
import PropTypes from "prop-types";

import Button from "./Button";
import { Input } from "./ui/input";

/** Adds a member the catalog doesn't list, by its full routing ID. */
export default function ManualMemberField({ onAdd, placeholder = "provider/model-id", disabled = false }) {
  const [value, setValue] = useState("");
  const submit = () => {
    if (!value.trim()) return;
    onAdd(value.trim());
    setValue("");
  };
  return (
    <div className="flex items-center gap-2">
      <Input
        aria-label="Model ID"
        value={value}
        disabled={disabled}
        spellCheck={false}
        autoCapitalize="none"
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          submit();
        }}
        placeholder={placeholder}
        className="min-w-0 flex-1 font-mono"
      />
      <Button type="button" variant="outline" onClick={submit} disabled={disabled || !value.trim()}>
        Add by ID
      </Button>
    </div>
  );
}

ManualMemberField.propTypes = {
  onAdd: PropTypes.func.isRequired,
  placeholder: PropTypes.string,
  disabled: PropTypes.bool,
};
