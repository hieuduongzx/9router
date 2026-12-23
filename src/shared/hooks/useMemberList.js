"use client";

import { useState } from "react";

import { comboRoutedModels, normalizeDisabledMembers } from "open-sse/services/comboMembers.js";

const valueOf = (model) => (typeof model === "string" ? model : model?.value || model?.name || "").trim();

/**
 * State of an ordered member list. Members are unique strings, and the
 * switched-off set follows them through a rename or a removal.
 */
export function useMemberList(initialMembers = [], initialDisabled = []) {
  const [members, setMembers] = useState(() => initialMembers || []);
  const [disabledMembers, setDisabledMembers] = useState(() => normalizeDisabledMembers(initialDisabled, initialMembers || []));

  const add = (models) => {
    const values = (Array.isArray(models) ? models : [models]).map(valueOf).filter(Boolean);
    setMembers((current) => [...new Set([...current, ...values])]);
  };

  const remove = (models) => {
    const gone = new Set((Array.isArray(models) ? models : [models]).map(valueOf));
    setMembers((current) => current.filter((member) => !gone.has(member)));
    setDisabledMembers((current) => current.filter((member) => !gone.has(member)));
  };

  const removeAt = (index) => {
    const next = members.filter((_, position) => position !== index);
    setMembers(next);
    setDisabledMembers((current) => normalizeDisabledMembers(current, next));
  };

  /** Returns false when the new ID is already in the list. */
  const renameAt = (index, value) => {
    const next = valueOf(value);
    if (!next || members.some((member, position) => member === next && position !== index)) return false;
    const previous = members[index];
    setMembers(members.map((member, position) => (position === index ? next : member)));
    setDisabledMembers((current) => current.map((member) => (member === previous ? next : member)));
    return true;
  };

  const toggle = (member, enabled) => {
    setDisabledMembers((current) => {
      const rest = current.filter((item) => item !== member);
      return enabled ? rest : [...rest, member];
    });
  };

  return {
    members,
    setMembers,
    disabledMembers,
    routed: comboRoutedModels({ models: members, disabledMembers }),
    add,
    remove,
    removeAt,
    renameAt,
    toggle,
  };
}
