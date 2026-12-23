"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Copy, Loader2, Trash2 } from "lucide-react";

import { ModelSelectModal } from "@/shared/components";
import ProviderIcon from "@/shared/components/ProviderIcon";
import { Alert, AlertDescription } from "@/shared/components/ui/alert";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { useCopyToClipboard } from "@/shared/hooks/useCopyToClipboard";
import { deriveProfileNameFromModel } from "./codexConfig";
import { AddButton, Field, ModelInput } from "./ToolLayout";

const ENDPOINT = "/api/cli-tools/codex-profiles";

const cleanName = (value) => value.toLowerCase().replace(/[^a-z0-9_-]/g, "");

/** Extra Codex profiles: a short name per model, each started with its own command. */
export default function CodexProfiles({ activeProviders, modelAliases }) {
  const [profiles, setProfiles] = useState([]);
  const [name, setName] = useState("");
  const [model, setModel] = useState("");
  const [picking, setPicking] = useState(false);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const [error, setError] = useState("");
  const { copied, copy } = useCopyToClipboard();

  const fetchProfiles = useCallback(async () => {
    try {
      const res = await fetch(ENDPOINT);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load profiles");
      setProfiles(data.profiles || []);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => { fetchProfiles(); }, [fetchProfiles]);

  const chooseModel = (value, provider) => {
    setModel(value);
    const source = provider || (value.includes("/") ? value.split("/")[0] : value);
    setName(deriveProfileNameFromModel(source, profiles.map((profile) => profile.name)));
  };

  const add = async () => {
    const cleanModel = model.trim();
    const profileName = cleanName(name.trim());
    if (!profileName || !cleanModel) return;
    setCreating(true);
    setError("");
    try {
      const res = await fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: profileName, model: cleanModel }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to add the profile");
      setName("");
      setModel("");
      fetchProfiles();
    } catch (err) {
      setError(err.message);
    } finally {
      setCreating(false);
    }
  };

  const remove = async (profileName) => {
    setDeleting(profileName);
    setError("");
    try {
      const res = await fetch(ENDPOINT, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: profileName }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Failed to delete the profile");
      fetchProfiles();
    } catch (err) {
      setError(err.message);
    } finally {
      setDeleting(null);
    }
  };

  return (
    <section className="rounded-xl border bg-card" aria-labelledby="codex-profiles-title">
      <div className="px-5 pt-5 sm:px-6">
        <h2 id="codex-profiles-title" className="text-base font-semibold">Profiles for other models</h2>
        <p className="mt-1 max-w-[70ch] text-[13px] text-muted-foreground">
          Give a model a short name, then start Codex with it. Each profile is saved as soon as you add it.
        </p>
      </div>
      {error ? (
        <div className="px-5 pt-4 sm:px-6">
          <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>
        </div>
      ) : null}
      {profiles.length ? (
        <ul className="mt-4 divide-y border-y">
          {profiles.map((profile) => (
            <li key={profile.name} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3 sm:px-6">
              <ProviderIcon
                providerId={profile.model.includes("/") ? profile.model.split("/")[0] : profile.name}
                size={20}
                fallbackText={profile.name.slice(0, 2).toUpperCase()}
              />
              <div className="min-w-0 flex-1" data-i18n-skip="true">
                <p className="text-sm font-semibold">{profile.name}</p>
                <p className="break-all font-mono text-[13px] text-muted-foreground">{profile.model}</p>
              </div>
              <div className="flex min-w-0 items-center gap-1">
                <code className="min-w-0 break-all font-mono text-[13px]" data-i18n-skip="true">{profile.command}</code>
                <Button type="button" variant="ghost" size="icon" onClick={() => copy(profile.command, profile.name)} aria-label="Copy command">
                  {copied === profile.name ? <Check aria-hidden /> : <Copy aria-hidden />}
                </Button>
                <Button type="button" variant="ghost" size="icon" onClick={() => remove(profile.name)} disabled={deleting === profile.name} aria-label={`Delete profile ${profile.name}`}>
                  {deleting === profile.name ? <Loader2 aria-hidden className="animate-spin" /> : <Trash2 aria-hidden />}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="divide-y px-5 sm:px-6">
        <Field label="Model">
          <ModelInput
            label="Profile model"
            value={model}
            onChange={(value) => (value ? chooseModel(value) : setModel(""))}
            onPick={() => setPicking(true)}
            canPick={Boolean(activeProviders?.length)}
            onEnter={add}
          />
        </Field>
        <Field label="Profile name" htmlFor="codex-profile-name">
          <div className="flex gap-2">
            <Input
              id="codex-profile-name"
              value={name}
              onChange={(event) => setName(cleanName(event.target.value))}
              onKeyDown={(event) => { if (event.key === "Enter") add(); }}
              placeholder="claude"
              spellCheck={false}
            />
            <AddButton size="default" onClick={add} disabled={!name.trim() || !model.trim() || creating}>Add profile</AddButton>
          </div>
        </Field>
      </div>

      {picking ? (
        <ModelSelectModal
          isOpen={picking}
          onClose={() => setPicking(false)}
          onSelect={(selected) => {
            setPicking(false);
            const value = selected?.value || selected?.id;
            if (value) chooseModel(value, selected?.provider);
          }}
          selectedModel={model}
          activeProviders={activeProviders}
          modelAliases={modelAliases}
          title="Choose a model for the profile"
        />
      ) : null}
    </section>
  );
}
