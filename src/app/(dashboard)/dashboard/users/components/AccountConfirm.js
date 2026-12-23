"use client";

import { useState } from "react";
import PropTypes from "prop-types";

import { ConfirmModal } from "@/shared/components/Modal";
import { notify } from "@/store/notificationStore";
import { patchAccount, removeAccount } from "./accountApi";
import { formatCredit } from "./userFormat";

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

function describe({ type, user, keyCount }) {
  const keys = keyCount > 0 ? plural(keyCount, "API key", "API keys") : "";
  switch (type) {
    case "suspend":
      return {
        title: `Suspend ${user.username}?`,
        message: `They are signed out and can't sign in again. ${keys ? `Requests with their ${keys} are refused.` : "They have no API keys."} The balance and history are kept, and you can reactivate the account at any time.`,
        confirmText: "Suspend account",
        variant: "danger",
        done: "Account suspended",
      };
    case "promote":
      return {
        title: `Make ${user.username} an administrator?`,
        message: "They will be able to see and change every account, balance, provider credential and setting, and their requests are no longer stopped when the balance runs out.",
        confirmText: "Make administrator",
        variant: "primary",
        done: "Account is now an administrator",
      };
    case "demote":
      return {
        title: `Remove administrator access from ${user.username}?`,
        message: `They lose the admin pages and keep their own keys and usage. Their requests are refused when the balance reaches zero; it is ${formatCredit(user.creditCents)} now.`,
        confirmText: "Remove access",
        variant: "danger",
        done: "Administrator access removed",
      };
    default:
      return {
        title: `Remove ${user.username}?`,
        message: `This deletes the account, its ${formatCredit(user.creditCents)} balance and credit history${keys ? `, and ${keys}. Apps using ${keyCount === 1 ? "that key" : "those keys"} stop working at once` : ""}. Past requests stay in the totals without an owner. This can't be undone.`,
        confirmText: "Remove account",
        variant: "danger",
        done: "Account removed",
      };
  }
}

const CHANGES = { suspend: { isActive: false }, promote: { role: "admin" }, demote: { role: "user" } };

/**
 * Confirms one account action, says what it costs, and carries it out.
 * `request` is `{ type: "suspend" | "promote" | "demote" | "remove", user, keyCount }` or null.
 */
export default function AccountConfirm({ request, onClose, onUpdated, onRemoved }) {
  const [busy, setBusy] = useState(false);
  if (!request) return null;
  const copy = describe(request);

  const run = async () => {
    setBusy(true);
    try {
      if (request.type === "remove") {
        await removeAccount(request.user.id);
        onRemoved(request.user);
      } else {
        onUpdated(await patchAccount(request.user.id, CHANGES[request.type]));
      }
      notify.success(copy.done);
      onClose();
    } catch (failure) {
      notify.error(failure.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ConfirmModal
      isOpen
      onClose={() => !busy && onClose()}
      onConfirm={run}
      title={copy.title}
      message={copy.message}
      confirmText={copy.confirmText}
      variant={copy.variant}
      loading={busy}
    />
  );
}

AccountConfirm.propTypes = {
  request: PropTypes.shape({ type: PropTypes.string, user: PropTypes.object, keyCount: PropTypes.number }),
  onClose: PropTypes.func.isRequired,
  onUpdated: PropTypes.func.isRequired,
  onRemoved: PropTypes.func.isRequired,
};
