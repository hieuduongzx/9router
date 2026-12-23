"use client";

import { useState } from "react";
import PropTypes from "prop-types";
import { Pencil, Trash2 } from "lucide-react";

import { Button as ActionButton, ConfirmModal, Input, Modal } from "@/shared/components";
import EmptyState from "@/shared/components/EmptyState";
import LobeProviderIcon from "@/shared/components/LobeProviderIcon";
import { Alert, AlertDescription } from "@/shared/components/ui/alert";
import { Button } from "@/shared/components/ui/button";
import { normalizeLobeIconKey } from "@/shared/utils/lobeIcons";
import { notify } from "@/store/notificationStore";

export function BrandForm({ brand, onClose, onSaved }) {
  const [name, setName] = useState(brand?.name || "");
  const [icon, setIcon] = useState(brand?.iconKey || "");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const iconKey = normalizeLobeIconKey(icon);

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/models/providers", {
        method: brand ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...(brand ? { id: brand.id } : {}), name: name.trim(), iconKey }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || "The brand could not be saved");
      notify.success(brand ? `Saved ${name.trim()}` : `Added ${name.trim()}`);
      await onSaved();
    } catch (reason) {
      setError(reason.message);
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={brand ? "Edit brand" : "Add brand"}
      footer={
        <>
          <ActionButton variant="outline" onClick={onClose} disabled={saving}>Cancel</ActionButton>
          <ActionButton type="submit" form="brand-form" loading={saving} disabled={!name.trim() || !iconKey}>
            {brand ? "Save brand" : "Add brand"}
          </ActionButton>
        </>
      }
    >
      <form id="brand-form" onSubmit={save} className="flex flex-col gap-4">
        <Input label="Name" value={name} onChange={(event) => setName(event.target.value)} placeholder="OpenAI" maxLength={80} autoFocus />
        <div className="flex items-start gap-3">
          <Input
            label="Icon"
            value={icon}
            onChange={(event) => setIcon(event.target.value)}
            placeholder="https://lobehub.com/icons/openai"
            hint="A lobehub.com/icons address, or just the icon name, such as openai."
            maxLength={240}
            className="min-w-0 flex-1"
          />
          <LobeProviderIcon iconKey={iconKey} name={name} className="mt-[1.375rem] size-9" />
        </div>
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
      </form>
    </Modal>
  );
}

BrandForm.propTypes = { brand: PropTypes.object, onClose: PropTypes.func.isRequired, onSaved: PropTypes.func.isRequired };

/** Brands own public models: they group the Models page and are the owner in /v1/models. */
export default function BrandsPanel({ brands, routes, onEdit, onAdd, onChanged }) {
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);

  const remove = async () => {
    setBusy(true);
    try {
      const response = await fetch(`/api/models/providers?id=${encodeURIComponent(deleting.id)}`, { method: "DELETE" });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || "The brand could not be deleted");
      notify.success(`Deleted ${deleting.name}`);
      await onChanged();
    } catch (reason) {
      notify.error(reason.message);
    } finally {
      setBusy(false);
      setDeleting(null);
    }
  };

  if (brands.length === 0) {
    return (
      <EmptyState
        title="No brands yet"
        description="A brand is the owner people see next to a model, such as OpenAI. Every route needs one before it can be published."
        action={<Button onClick={onAdd}>Add brand</Button>}
      />
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <p className="max-w-[70ch] text-sm text-muted-foreground">
        The owner shown next to a model on the Models page and in <code className="font-mono text-[13px]">/v1/models</code>. A brand can be deleted once no route uses it.
      </p>
      <ul className="divide-y divide-border rounded-xl border border-border bg-card">
        {brands.map((brand) => {
          const used = routes.filter((route) => String(route.modelProvider || "").toLowerCase() === brand.name.toLowerCase()).length;
          return (
            <li key={brand.id} className="flex min-w-0 items-center gap-3 px-4 py-3 sm:px-6">
              <LobeProviderIcon iconKey={brand.iconKey} name={brand.name} className="size-8" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{brand.name}</p>
                <p className="text-[13px] text-muted-foreground">{used === 0 ? "Not used" : used === 1 ? "1 route" : `${used} routes`}</p>
              </div>
              <Button variant="ghost" size="icon" aria-label={`Edit ${brand.name}`} onClick={() => onEdit(brand)}><Pencil /></Button>
              <Button
                variant="ghost"
                size="icon"
                disabled={used > 0}
                aria-label={used > 0 ? `${brand.name} is used by routes and can't be deleted` : `Delete ${brand.name}`}
                onClick={() => setDeleting(brand)}
              >
                <Trash2 />
              </Button>
            </li>
          );
        })}
      </ul>
      <ConfirmModal
        isOpen={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={remove}
        loading={busy}
        title="Delete brand"
        message={`Delete ${deleting?.name || ""}? No route uses it.`}
        confirmText="Delete brand"
      />
    </div>
  );
}

BrandsPanel.propTypes = {
  brands: PropTypes.array.isRequired,
  routes: PropTypes.array.isRequired,
  onEdit: PropTypes.func.isRequired,
  onAdd: PropTypes.func.isRequired,
  onChanged: PropTypes.func.isRequired,
};
