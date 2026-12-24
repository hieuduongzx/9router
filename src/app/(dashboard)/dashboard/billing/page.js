"use client";

import { useAuthStatus } from "@/shared/hooks/useAuthStatus";
import WalletTab from "../account/WalletTab";

export default function BillingPage() {
  const { account } = useAuthStatus();
  return <WalletTab isAdmin={account?.role === "admin"} />;
}
