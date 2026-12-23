"use client";

import { useEffect, useState } from "react";
import PropTypes from "prop-types";
import { Check } from "lucide-react";

import { Modal } from "@/shared/components";
import { Alert, AlertDescription } from "@/shared/components/ui/alert";
import { Input } from "@/shared/components/ui/input";
import { Skeleton } from "@/shared/components/ui/skeleton";

/** Chooses a language; `load` returns [{ code, name, voices }] and runs when the dialog opens. */
export default function TtsLanguagePicker({ load, selected, onSelect, onClose }) {
  const [languages, setLanguages] = useState(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");

  useEffect(() => {
    let alive = true;
    load()
      .then((list) => alive && setLanguages(list))
      .catch((reason) => alive && setError(reason.message || "Voices could not be loaded"));
    return () => {
      alive = false;
    };
    // The dialog is mounted for one opening, so it loads once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const needle = query.trim().toLowerCase();
  const shown = (languages || []).filter((item) => !needle || item.name.toLowerCase().includes(needle) || item.code.toLowerCase().includes(needle));

  return (
    <Modal isOpen onClose={onClose} title="Choose a language" bodyClassName="flex flex-col gap-3">
      <Input autoFocus type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search languages" aria-label="Search languages" />
      {error ? (
        <Alert variant="destructive">
          <AlertDescription className="break-words">{error}</AlertDescription>
        </Alert>
      ) : languages === null ? (
        <div className="flex flex-col gap-2" aria-busy="true">
          {[0, 1, 2, 3].map((row) => <Skeleton key={row} className="h-10 w-full" />)}
        </div>
      ) : shown.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">No language matches.</p>
      ) : (
        <ul className="-mx-2">
          {shown.map((language) => (
            <li key={language.code}>
              <button
                type="button"
                aria-pressed={selected === language.code}
                onClick={() => onSelect(language)}
                className="flex min-h-10 w-full items-center gap-3 rounded-md px-2 text-left text-sm outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/60"
              >
                <span className="min-w-0 flex-1 truncate">{language.name}</span>
                <span className="shrink-0 text-[13px] text-muted-foreground">{language.voices.length === 1 ? "1 voice" : `${language.voices.length} voices`}</span>
                <Check aria-hidden className={selected === language.code ? "size-4 shrink-0" : "invisible size-4 shrink-0"} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

TtsLanguagePicker.propTypes = {
  load: PropTypes.func.isRequired,
  selected: PropTypes.string,
  onSelect: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
};
