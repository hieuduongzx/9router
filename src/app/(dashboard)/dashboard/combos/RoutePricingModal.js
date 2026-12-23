"use client";

import { useState } from "react";
import PropTypes from "prop-types";

import { Button, Modal } from "@/shared/components";
import { Alert, AlertDescription } from "@/shared/components/ui/alert";
import RateFields, { useRateDraft } from "./RateFields";

export default function RoutePricingModal({ route, onClose, onSave }) {
  const rate = useRateDraft(route);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const save = async () => {
    setSaving(true);
    setError("");
    try {
      if (rate.mode) await onSave(rate.mode === "reset" ? { mode: "reset" } : { mode: "set", pricing: rate.pricing() });
      onClose();
    } catch (reason) {
      setError(reason.message);
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={`Rate for ${route.name}`}
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button onClick={save} loading={saving}>Save rate</Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <RateFields
          rate={rate}
          routeName={route.name}
          billingKey={`${route.pricingTarget?.provider}/${route.pricingTarget?.model}`}
          disabled={saving}
        />
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
      </div>
    </Modal>
  );
}

RoutePricingModal.propTypes = {
  route: PropTypes.object.isRequired,
  onClose: PropTypes.func.isRequired,
  onSave: PropTypes.func.isRequired,
};
