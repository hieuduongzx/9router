import { Suspense } from "react";
import SettingsClient from "./SettingsClient";

export default function SettingsPage() {
  // The section comes from `?section=`, which needs a Suspense boundary to prerender.
  return (
    <Suspense fallback={null}>
      <SettingsClient />
    </Suspense>
  );
}
