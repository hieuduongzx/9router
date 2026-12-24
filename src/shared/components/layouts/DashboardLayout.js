"use client";

import { usePathname } from "next/navigation";
import PropTypes from "prop-types";

import AppShell from "../shell/AppShell";

/** Routes that own their height and scrolling: no page title, no padding. */
const FULL_BLEED_ROUTES = new Set([
  "/dashboard/basic-chat",
  "/admin/basic-chat",
  "/dashboard/playground",
  "/dashboard/console-log",
  "/admin/console-log",
]);

export default function DashboardLayout({ children, variant = "user" }) {
  return <AppShell variant={variant} fullBleed={FULL_BLEED_ROUTES.has(usePathname())}>{children}</AppShell>;
}

DashboardLayout.propTypes = {
  children: PropTypes.node,
  variant: PropTypes.oneOf(["user", "admin"]),
};
