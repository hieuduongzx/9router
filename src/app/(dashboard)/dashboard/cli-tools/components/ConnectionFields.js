"use client";

import { useId } from "react";

import ApiKeySelect from "./ApiKeySelect";
import BaseUrlSelect from "./BaseUrlSelect";
import { Field } from "./ToolLayout";

/** Where the tool sends requests and which key it uses. Every tool asks for both. */
export default function ConnectionFields({ url, apiKey, onApiKeyChange, apiKeys }) {
  const urlId = useId();
  const keyId = useId();
  return (
    <>
      <Field label="Endpoint" hint="Must be reachable from where the tool runs." htmlFor={urlId}>
        <BaseUrlSelect id={urlId} {...url} />
      </Field>
      <Field label="API key" htmlFor={keyId}>
        <ApiKeySelect id={keyId} value={apiKey} onChange={onApiKeyChange} apiKeys={apiKeys} />
      </Field>
    </>
  );
}
