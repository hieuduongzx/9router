"use client";

import { useState } from "react";
import PropTypes from "prop-types";
import { ChevronDown } from "lucide-react";

import SegmentedControl from "@/shared/components/SegmentedControl";

const PROVIDERS = [
  { value: "entra", label: "Entra ID" },
  { value: "okta", label: "Okta or Auth0" },
  { value: "aws", label: "AWS" },
  { value: "keycloak", label: "Keycloak or Authentik" },
];

function Code({ children }) {
  return <code className="break-all rounded-sm bg-muted px-1 py-0.5 font-mono text-[13px] text-foreground">{children}</code>;
}

Code.propTypes = { children: PropTypes.node };

function stepsFor(provider, acsUrl, entityId) {
  switch (provider) {
    case "okta":
      return [
        <>In Applications, choose Create App Integration, then SAML 2.0.</>,
        <>Single sign-on URL: <Code>{acsUrl}</Code></>,
        <>Audience URI (SP Entity ID): <Code>{entityId}</Code></>,
        <>Set the Name ID format to EmailAddress.</>,
        <>Download the identity provider metadata, or copy the X.509 certificate.</>,
      ];
    case "aws":
      return [
        <>In IAM Identity Center, open Applications, choose Add application, then Add custom SAML 2.0 application.</>,
        <>Application ACS URL: <Code>{acsUrl}</Code></>,
        <>Application SAML audience: <Code>{entityId}</Code></>,
        <>In Attribute mappings, map <Code>Subject</Code> or <Code>email</Code> to <Code>{"${user:email}"}</Code>.</>,
        <>Download the IAM Identity Center SAML metadata file.</>,
      ];
    case "keycloak":
      return [
        <>In Clients, choose Create client, then SAML.</>,
        <>Client ID: <Code>{entityId}</Code></>,
        <>Master SAML Processing URL: <Code>{acsUrl}</Code></>,
        <>Export the SAML descriptor, or copy the provider certificate in PEM format.</>,
      ];
    default:
      return [
        <>In Enterprise applications, choose New application, then Create your own application.</>,
        <>Open Single sign-on and choose SAML.</>,
        <>Identifier (Entity ID): <Code>{entityId}</Code></>,
        <>Reply URL (ACS): <Code>{acsUrl}</Code></>,
        <>Download Federation Metadata XML, or copy the X.509 certificate.</>,
      ];
  }
}

/** Step lists for the identity providers people ask about, folded away by default. */
export default function SamlGuide({ acsUrl, entityId }) {
  const [provider, setProvider] = useState(PROVIDERS[0].value);
  return (
    <details className="group rounded-lg bg-muted">
      <summary className="flex min-h-11 list-none items-center justify-between gap-3 rounded-lg px-4 text-sm font-semibold outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60 [&::-webkit-details-marker]:hidden">
        How to set up your identity provider
        <ChevronDown aria-hidden className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180" />
      </summary>
      <div className="flex flex-col gap-4 px-4 pb-4">
        <SegmentedControl ariaLabel="Identity provider" options={PROVIDERS} value={provider} onChange={setProvider} className="self-start" />
        <ol className="list-decimal space-y-2 pl-5 text-sm text-muted-foreground">
          {stepsFor(provider, acsUrl, entityId).map((step, index) => <li key={index}>{step}</li>)}
        </ol>
        <p className="text-sm text-muted-foreground">Then import the metadata file below, or fill in the fields by hand.</p>
      </div>
    </details>
  );
}

SamlGuide.propTypes = { acsUrl: PropTypes.string.isRequired, entityId: PropTypes.string.isRequired };
