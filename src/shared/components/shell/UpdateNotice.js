"use client";

import { useState } from "react";
import PropTypes from "prop-types";
import { Download } from "lucide-react";

import { APP_CONFIG, UPDATER_CONFIG } from "@/shared/constants/config";
import { useCopyToClipboard } from "@/shared/hooks/useCopyToClipboard";
import TerminalBlock from "../TerminalBlock";
import { Button } from "../ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import { useUpdateInfo } from "./useShellData";

const INSTALL_CMD = UPDATER_CONFIG.installCmdLatest;

/**
 * "A newer release is available". Administrators get the install command and
 * the copy-and-shut-down flow; other accounts are told who can install it.
 */
export default function UpdateNotice({ isAdmin = false, onField = false }) {
  const info = useUpdateInfo();
  const [open, setOpen] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [disconnected, setDisconnected] = useState(false);
  const { copied, copy } = useCopyToClipboard(2000);
  const counting = countdown > 0;

  const copyAndShutdown = () => {
    copy(INSTALL_CMD);
    let remaining = UPDATER_CONFIG.shutdownCountdownSec;
    setCountdown(remaining);
    const timer = setInterval(() => {
      remaining -= 1;
      setCountdown(remaining);
      if (remaining <= 0) {
        clearInterval(timer);
        fetch("/api/version/shutdown", { method: "POST" }).catch(() => {});
        setOpen(false);
        setDisconnected(true);
      }
    }, 1000);
  };

  if (!info && !disconnected) return null;

  return (
    <>
      <Button variant={onField ? "field" : "outline"} size="sm" onClick={() => setOpen(true)} className={onField ? "w-full justify-start" : undefined}>
        <Download />
        Update available
      </Button>

      <Dialog
        open={open}
        onOpenChange={(next) => {
          // Once the shutdown countdown has started it can't be dismissed.
          if (!counting) setOpen(next);
        }}
      >
        <DialogContent showCloseButton={!counting}>
          <DialogHeader>
            <DialogTitle>A newer {APP_CONFIG.name} release is available</DialogTitle>
            <DialogDescription>
              {isAdmin
                ? "Copy the install command, shut the server down, then run the command and start the server again."
                : "Ask an administrator to install the update."}
            </DialogDescription>
          </DialogHeader>
          {isAdmin ? <TerminalBlock command={INSTALL_CMD} /> : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={counting}>
              Close
            </Button>
            {isAdmin ? (
              <Button onClick={copyAndShutdown} disabled={counting}>
                {counting ? `Shutting down in ${countdown}s…` : copied ? "Copied" : "Copy and shut down"}
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={disconnected}>
        <DialogContent
          showCloseButton={false}
          // The server is gone; dismissing would only leave a dead page.
          onEscapeKeyDown={(event) => event.preventDefault()}
          onInteractOutside={(event) => event.preventDefault()}
          className="sm:max-w-sm"
        >
          <DialogHeader>
            <DialogTitle>Server stopped</DialogTitle>
            <DialogDescription>Install the update, start {APP_CONFIG.name} again, then reload this page.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={() => globalThis.location.reload()}>Reload page</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

UpdateNotice.propTypes = { isAdmin: PropTypes.bool, onField: PropTypes.bool };
