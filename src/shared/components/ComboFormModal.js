"use client";

import { useEffect, useId, useState } from "react";
import PropTypes from "prop-types";
import { Plus } from "lucide-react";

import Button from "./Button";
import EmptyState from "./EmptyState";
import ManualMemberField from "./ManualMemberField";
import MemberOrderEditor from "./MemberOrderEditor";
import Modal from "./Modal";
import ModelSelectModal from "./ModelSelectModal";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { useMemberList } from "@/shared/hooks/useMemberList";
import { describeMember, memberHealth } from "@/shared/utils/memberHealth";

const VALID_NAME_REGEX = /^[a-zA-Z0-9_.\-]+$/;

/** Create or edit a combo: a name and an ordered member list. `forcePrefix` is always prepended to the name. */
export default function ComboFormModal({ isOpen, combo, onClose, onSave, activeProviders = [], kindFilter = null, forcePrefix = "", title }) {
  const nameId = useId();
  const [name, setName] = useState(() => {
    const saved = combo?.name || "";
    return forcePrefix && saved.startsWith(forcePrefix) ? saved.slice(forcePrefix.length) : saved;
  });
  const list = useMemberList(combo?.models);
  const [picking, setPicking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [modelAliases, setModelAliases] = useState({});
  const isEdit = Boolean(combo);

  useEffect(() => {
    if (!isOpen) return;
    fetch("/api/models/alias")
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => data && setModelAliases(data.aliases || {}))
      .catch(() => {});
  }, [isOpen]);

  const nameError = name && !VALID_NAME_REGEX.test(forcePrefix + name) ? "Use letters, numbers, dots, dashes and underscores." : "";
  const context = { connections: activeProviders };

  const save = async () => {
    setSaving(true);
    setError("");
    try {
      await onSave({ name: forcePrefix + name.trim(), models: list.members });
    } catch (reason) {
      setError(reason?.message || "The route was not saved. Try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        title={title || (isEdit ? "Edit route" : "Create route")}
        size="2xl"
        footer={
          <>
            <Button onClick={onClose} variant="outline" disabled={saving}>Cancel</Button>
            <Button onClick={save} disabled={!name.trim() || Boolean(nameError) || saving} loading={saving}>
              {isEdit ? "Save changes" : "Create route"}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            <Label htmlFor={nameId}>Name</Label>
            <div className="flex items-center gap-2">
              {forcePrefix ? <span className="shrink-0 font-mono text-sm text-muted-foreground">{forcePrefix}</span> : null}
              <Input
                id={nameId}
                value={name}
                aria-invalid={nameError ? true : undefined}
                aria-describedby={`${nameId}-note`}
                spellCheck={false}
                onChange={(event) => {
                  const value = event.target.value;
                  setName(forcePrefix && value.startsWith(forcePrefix) ? value.slice(forcePrefix.length) : value);
                }}
                placeholder="my-combo"
              />
            </div>
            <p id={`${nameId}-note`} className={nameError ? "text-[13px] text-destructive" : "text-[13px] text-muted-foreground"}>
              {nameError || "The model name clients send."}
            </p>
          </div>

          <section className="flex flex-col gap-3">
            <div className="flex items-end justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold">Members</h3>
                <p className="text-[13px] text-muted-foreground">Tried from top to bottom until one answers.</p>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={() => setPicking(true)}>
                <Plus /> Add models
              </Button>
            </div>
            {list.members.length === 0 ? (
              <EmptyState compact title="No members yet" description="Add the models this route may use." className="rounded-lg border border-border" />
            ) : (
              <MemberOrderEditor
                members={list.members}
                onChange={list.setMembers}
                onRename={list.renameAt}
                onRemove={list.removeAt}
                describe={(member) => describeMember(member, context)}
                getStatus={activeProviders.length > 0 ? (member) => {
                  const health = memberHealth(member, context);
                  return health?.ready ? null : health;
                } : undefined}
              />
            )}
            <ManualMemberField onAdd={list.add} />
          </section>

          {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
        </div>
      </Modal>

      {picking ? (
        <ModelSelectModal
          isOpen
          onClose={() => setPicking(false)}
          onSelect={list.add}
          onDeselect={list.remove}
          onSelectBatch={list.add}
          onDeselectBatch={list.remove}
          activeProviders={activeProviders}
          modelAliases={modelAliases}
          title="Add models"
          kindFilter={kindFilter}
          addedModelValues={list.members}
          closeOnSelect={false}
        />
      ) : null}
    </>
  );
}

ComboFormModal.propTypes = {
  isOpen: PropTypes.bool,
  combo: PropTypes.object,
  onClose: PropTypes.func.isRequired,
  onSave: PropTypes.func.isRequired,
  activeProviders: PropTypes.array,
  kindFilter: PropTypes.string,
  forcePrefix: PropTypes.string,
  title: PropTypes.string,
};
