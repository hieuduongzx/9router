"use client";

import Link from "next/link";
import PropTypes from "prop-types";

import { Button } from "@/shared/components/ui/button";
import { PUBLIC_BUTTON } from "./Section";
import { usePublicSession } from "./usePublicSession";

/** The way in: sign up, sign in when sign-up is closed, or the dashboard for someone already signed in. */
export default function StartButton({ children = "Get started", size = "lg" }) {
  const { signedIn, registrationEnabled } = usePublicSession();
  let href = "/login?mode=register";
  let label = children;
  if (signedIn) [href, label] = ["/dashboard", "Dashboard"];
  else if (!registrationEnabled) [href, label] = ["/login", "Sign in"];
  return (
    <Button asChild size={size} className={PUBLIC_BUTTON}>
      <Link href={href}><span>{label}</span></Link>
    </Button>
  );
}

StartButton.propTypes = { children: PropTypes.string, size: PropTypes.string };
