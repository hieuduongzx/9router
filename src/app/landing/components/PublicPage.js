import PropTypes from "prop-types";

import PublicFooter from "./PublicFooter";
import PublicHeader from "./PublicHeader";

/** Shell for the inner public pages: heading on the green field, content below. */
export default function PublicPage({ title, description, children }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <PublicHeader />
      <main className="flex-1">
        <div className="on-field bg-field pb-36 pt-10 text-field-foreground sm:pt-16">
          <div className="mx-auto w-full max-w-[1280px] px-5 sm:px-8">
            <h1 className="font-denom max-w-[16ch] text-[clamp(2.5rem,6vw,4.5rem)]">{title}</h1>
            <p className="mt-5 max-w-[58ch] text-pretty text-lg text-field-muted">{description}</p>
          </div>
        </div>
        <div className="mx-auto -mt-24 w-full max-w-[1280px] px-3 pb-24 sm:px-8">{children}</div>
      </main>
      <PublicFooter />
    </div>
  );
}

PublicPage.propTypes = { title: PropTypes.node, description: PropTypes.node, children: PropTypes.node };
