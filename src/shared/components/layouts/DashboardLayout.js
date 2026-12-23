"use client";

import { usePathname } from "next/navigation";
import PropTypes from "prop-types";

import AdminShell from "../shell/AdminShell";
import UserShell from "../shell/UserShell";

/** Routes that own their height and scrolling: no page title, no padding. */
const FULL_BLEED_ROUTES = new Set([
  "/dashboard/basic-chat",
  "/admin/basic-chat",
  "/dashboard/console-log",
  "/admin/console-log",
]);

export default function DashboardLayout({ children, variant = "user" }) {
  const Shell = variant === "admin" ? AdminShell : UserShell;
  return <Shell fullBleed={FULL_BLEED_ROUTES.has(usePathname())}>{children}</Shell>;
}

DashboardLayout.propTypes = {
  children: PropTypes.node,
  variant: PropTypes.oneOf(["user", "admin"]),
};
