"use client";

import { useState } from "react";
import PropTypes from "prop-types";
import { v4 as uuid } from "uuid";

import Button from "@/shared/components/Button";
import Input from "@/shared/components/Input";
import Modal from "@/shared/components/Modal";
import { Alert, AlertDescription, AlertTitle } from "@/shared/components/ui/alert";
import { Progress } from "@/shared/components/ui/progress";
import { notify } from "@/store/notificationStore";
import { adjustCredit, patchAccount, removeAccount } from "./accountApi";
import { NUMBER_FORMAT, formatCredit, parseCents } from "./userFormat";

const NAMES_SHOWN = 8;

const ACTIONS = {
  credit: {
    title: (count) => `Add credit to ${count} accounts`,
    button: "Add credit",
    running: (done, count) => `Adding credit: ${done} of ${count}`,
    done: "Credit added",
    failed: "Credit is not confirmed for these accounts",
  },
  suspend: {
    title: (count) => `Suspend ${count} accounts?`,
    message: "They are signed out, and every request with their API keys is refused. Balances and history are kept, and you can reactivate them at any time.",
    button: "Suspend accounts",
    running: (done, count) => `Suspending: ${done} of ${count}`,
    done: "Accounts suspended",
    failed: "These accounts were not suspended",
  },
  reactivate: {
    title: (count) => `Reactivate ${count} accounts?`,
    message: "They can sign in again, and their active API keys work again at once.",
    button: "Reactivate accounts",
    running: (done, count) => `Reactivating: ${done} of ${count}`,
    done: "Accounts reactivated",
    failed: "These accounts were not reactivated",
  },
  remove: {
    title: (count) => `Remove ${count} accounts?`,
    message: "This deletes the accounts with their balance, credit history and API keys. Past requests stay in the totals without an owner. This can't be undone.",
    button: "Remove accounts",
    running: (done, count) => `Removing: ${done} of ${count}`,
    done: "Accounts removed",
    failed: "These accounts were not removed",
  },
};

function Names({ users }) {
  const hidden = users.length - NAMES_SHOWN;
  return (
    <p className="break-words text-sm">
      <span data-i18n-skip="true" className="font-semibold">{users.slice(0, NAMES_SHOWN).map((user) => user.username).join(", ")}</span>
      {hidden > 0 ? <span className="text-muted-foreground"> {`and ${hidden} more`}</span> : null}
    </p>
  );
}

Names.propTypes = { users: PropTypes.array.isRequired };

function Figure({ label, value }) {
  return (
    <div>
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-lg font-semibold">{value}</dd>
    </div>
  );
}

Figure.propTypes = { label: PropTypes.string.isRequired, value: PropTypes.string.isRequired };

/**
 * One action on several accounts: says what it does, carries it out one account at
 * a time, and stays open to name every account it failed on and try those again. Mount only while open;
 * the accounts are the ones selected at that moment, whatever the list does after.
 *
 * `onDone` gets the ids that were changed, so the caller can keep the rest selected.
 */
export default function BulkAccountsModal({ type, users, onClose, onUpdated, onRemoved, onDone }) {
  const [targets] = useState(users);
  // One per account for as long as this is open, so a retry never credits an account twice.
  const [creditKeys] = useState(() => new Map(users.map((user) => [user.id, uuid()])));
  const [batch, setBatch] = useState(users);
  const [phase, setPhase] = useState("form");
  const [progress, setProgress] = useState(0);
  const [failures, setFailures] = useState([]);
  const [typed, setTyped] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");

  const action = ACTIONS[type];
  const count = targets.length;
  const cents = parseCents(amount);
  const admins = targets.filter((user) => user.role === "admin").length;
  const ready = type === "remove" ? typed.trim() === String(count) : type === "credit" ? cents > 0 : true;
  const running = phase === "running";

  const apply = async (user) => {
    if (type === "remove") {
      await removeAccount(user.id).catch((failure) => {
        // Gone already: an earlier attempt removed it and its answer was lost.
        if (failure.status !== 404) throw failure;
      });
      onRemoved(user);
    } else if (type === "credit") {
      onUpdated((await adjustCredit(user.id, { cents, note: note.trim(), idempotencyKey: creditKeys.get(user.id) })).user);
    } else {
      onUpdated(await patchAccount(user.id, { isActive: type === "reactivate" }));
    }
  };

  const run = async (list) => {
    setBatch(list);
    setProgress(0);
    setPhase("running");
    const failed = [];
    for (const [index, user] of list.entries()) {
      try {
        await apply(user);
      } catch (failure) {
        failed.push({ user, reason: failure.message });
      }
      setProgress(index + 1);
    }
    const failedIds = new Set(failed.map(({ user }) => user.id));
    onDone(list.filter((user) => !failedIds.has(user.id)).map((user) => user.id));
    if (failed.length) {
      setFailures(failed);
      setPhase("result");
      return;
    }
    notify.success(action.done);
    onClose();
  };

  if (phase === "result") {
    return (
      <Modal
        isOpen
        onClose={onClose}
        closeOnOverlay={false}
        title={`${count - failures.length} of ${count} accounts done`}
        footer={
          <>
            <Button variant="outline" onClick={onClose}>Close</Button>
            <Button onClick={() => run(failures.map(({ user }) => user))}>Try again</Button>
          </>
        }
      >
        <Alert variant="destructive">
          <AlertTitle>{action.failed}</AlertTitle>
          <AlertDescription>
            <ul className="flex flex-col gap-1.5">
              {failures.map(({ user, reason }) => (
                <li key={user.id} className="break-words">
                  <span data-i18n-skip="true" className="font-semibold">{user.username}</span>
                  {": "}
                  <span>{reason}</span>
                </li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
        <p className="mt-3 text-sm text-muted-foreground">
          {type === "credit"
            ? "Trying again here never adds the credit twice. After you close this, check these balances before you add more."
            : "They stay selected in the list."}
        </p>
      </Modal>
    );
  }

  return (
    <Modal
      isOpen
      onClose={() => !running && onClose()}
      closeOnOverlay={false}
      title={action.title(count)}
      footer={
        <>
          <Button type="button" variant="outline" disabled={running} onClick={onClose}>Cancel</Button>
          <Button type="submit" form="bulk-accounts" variant={type === "remove" || type === "suspend" ? "danger" : "primary"} loading={running} disabled={!ready}>{action.button}</Button>
        </>
      }
    >
      <form
        id="bulk-accounts"
        onSubmit={(event) => {
          event.preventDefault();
          if (ready && phase === "form") run(targets);
        }}
        className="flex flex-col gap-4"
      >
        <Names users={batch} />
        {action.message ? <p className="text-sm text-muted-foreground">{action.message}</p> : null}

        {type === "remove" ? (
          <>
            <dl className="grid grid-cols-2 gap-4 rounded-lg bg-muted px-4 py-3">
              <Figure label="Balance lost" value={formatCredit(targets.reduce((sum, user) => sum + (user.creditCents || 0), 0))} />
              <Figure label="API keys that stop working" value={NUMBER_FORMAT.format(targets.reduce((sum, user) => sum + (user.apiKeyCount || 0), 0))} />
            </dl>
            {admins ? <p className="text-sm font-semibold text-destructive">{admins === 1 ? "1 of them is an administrator." : `${admins} of them are administrators.`}</p> : null}
            <Input label={`Type ${count} to confirm`} inputMode="numeric" autoComplete="off" value={typed} disabled={running} onChange={(event) => setTyped(event.target.value)} className="max-w-48" autoFocus />
          </>
        ) : null}

        {type === "credit" ? (
          <>
            <Input
              label="Amount for each account (USD)"
              type="number"
              min="0"
              max="1000000"
              step="0.01"
              inputMode="decimal"
              placeholder="0.00"
              value={amount}
              disabled={running}
              onChange={(event) => setAmount(event.target.value)}
              error={amount && !(cents > 0) ? "Enter more than 0, with at most two decimals." : undefined}
              autoFocus
            />
            <Input label="Note" maxLength={200} placeholder="Optional, shown in the credit history" value={note} disabled={running} onChange={(event) => setNote(event.target.value)} />
            <dl className="grid grid-cols-2 gap-4 rounded-lg bg-muted px-4 py-3">
              <Figure label="Accounts" value={NUMBER_FORMAT.format(count)} />
              <Figure label="Credit added in total" value={cents > 0 ? formatCredit(cents * count) : "—"} />
            </dl>
          </>
        ) : null}

        {running ? (
          <div className="flex flex-col gap-2">
            <p role="status" className="text-sm font-semibold">{action.running(progress, batch.length)}</p>
            <Progress value={(progress / batch.length) * 100} aria-label="Progress" />
          </div>
        ) : null}
      </form>
    </Modal>
  );
}

BulkAccountsModal.propTypes = {
  type: PropTypes.oneOf(Object.keys(ACTIONS)).isRequired,
  users: PropTypes.array.isRequired,
  onClose: PropTypes.func.isRequired,
  onUpdated: PropTypes.func.isRequired,
  onRemoved: PropTypes.func.isRequired,
  onDone: PropTypes.func.isRequired,
};
