import PropTypes from "prop-types";

import PublicFooter from "./PublicFooter";
import PublicHeader from "./PublicHeader";

/** Shell for the inner public pages: heading, then content. */
export default function PublicPage({ title, description, children }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <PublicHeader />
      <main className="mx-auto w-full max-w-[1200px] flex-1 px-3 pb-24 pt-12 sm:px-8 sm:pt-20">
        <div className="px-2 pb-10 sm:px-0">
          <h1 className="font-display text-[clamp(2.25rem,5vw,3.5rem)] leading-[1.02] tracking-[-0.035em]">{title}</h1>
          <p className="mt-4 max-w-[58ch] text-pretty text-base text-muted-foreground">{description}</p>
        </div>
        {children}
      </main>
      <PublicFooter />
    </div>
  );
}

PublicPage.propTypes = { title: PropTypes.node, description: PropTypes.node, children: PropTypes.node };
