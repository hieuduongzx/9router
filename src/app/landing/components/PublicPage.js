import PropTypes from "prop-types";

import PublicFooter from "./PublicFooter";
import PublicHeader from "./PublicHeader";
import Section from "./Section";

/** Shell for the inner public pages: heading, then content, in the same grid. */
export default function PublicPage({ title, description, children }) {
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <PublicHeader />
      <main className="flex flex-1 flex-col">
        <Section className="overflow-hidden py-12 sm:py-16">
          <div aria-hidden className="dot-field pointer-events-none absolute inset-x-0 bottom-0 h-1/2 opacity-25" />
          <h1 className="font-headline relative text-[1.875rem] leading-[1.15] sm:text-[2.25rem]">{title}</h1>
          <p className="relative mt-3 max-w-[62ch] text-pretty text-base text-muted-foreground">{description}</p>
        </Section>
        <Section fill className="py-12 sm:py-14">{children}</Section>
      </main>
      <PublicFooter />
    </div>
  );
}

PublicPage.propTypes = { title: PropTypes.node, description: PropTypes.node, children: PropTypes.node };
