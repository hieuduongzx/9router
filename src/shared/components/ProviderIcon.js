"use client";

import { useState } from "react";
import PropTypes from "prop-types";
import { getProviderIconSrc, markProviderIconMissing } from "@/shared/utils/providerIcon";

function resolveSrc(src, providerId) {
  if (providerId) return getProviderIconSrc(providerId);
  if (!src) return null;
  const m = String(src).match(/^\/providers\/([^/]+)\.png$/i);
  if (m) return getProviderIconSrc(m[1]);
  return src;
}

export default function ProviderIcon({
  src,
  providerId,
  alt,
  size = 32,
  className = "",
  fallbackText = "?",
  fallbackColor,
}) {
  const effectiveSrc = resolveSrc(src, providerId);
  // Remembered per source, so a reused icon tries again when its provider changes.
  const [failedSrc, setFailedSrc] = useState(null);

  const handleError = () => {
    const m = effectiveSrc.match(/^\/providers\/([^/]+)\.png$/i);
    if (m) markProviderIconMissing(m[1]);
    if (providerId) markProviderIconMissing(providerId);
    setFailedSrc(effectiveSrc);
  };

  if (!effectiveSrc || failedSrc === effectiveSrc) {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-sm font-semibold ${className}`.trim()}
        style={{
          width: size,
          height: size,
          color: fallbackColor,
          fontSize: Math.max(11, Math.floor(size * 0.38)),
        }}
      >
        {fallbackText}
      </span>
    );
  }

  return (
    <img
      src={effectiveSrc}
      alt={alt}
      width={size}
      height={size}
      // Many logos are black on transparent, so dark mode puts them on a white tile.
      className={`rounded-sm dark:bg-white ${className}`.trim()}
      loading="lazy"
      decoding="async"
      // A server-rendered image can fail before React listens for the error event. SVGs are left
      // out: without a size of their own they report a width of 0 in Firefox.
      ref={(image) => { if (image?.complete && image.currentSrc && image.naturalWidth === 0 && !effectiveSrc.endsWith(".svg")) handleError(); }}
      onError={handleError}
    />
  );
}

ProviderIcon.propTypes = {
  src: PropTypes.string,
  providerId: PropTypes.string,
  alt: PropTypes.string,
  size: PropTypes.number,
  className: PropTypes.string,
  fallbackText: PropTypes.string,
  fallbackColor: PropTypes.string,
};
