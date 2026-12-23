"use client";

import PropTypes from "prop-types";
import { CircleAlert, CircleCheck } from "lucide-react";

import { Alert, AlertDescription } from "@/shared/components/ui/alert";

/** Result of a saved form, beside its button. `status` is `{ type, message }` or null. */
export default function FormStatus({ status }) {
  if (!status) return null;
  const failed = status.type === "error";
  return (
    <Alert variant={failed ? "destructive" : "success"} role={failed ? "alert" : "status"}>
      {failed ? <CircleAlert aria-hidden /> : <CircleCheck aria-hidden />}
      <AlertDescription>{status.message}</AlertDescription>
    </Alert>
  );
}

FormStatus.propTypes = {
  status: PropTypes.shape({ type: PropTypes.oneOf(["success", "error"]), message: PropTypes.string }),
};
