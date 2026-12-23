import PropTypes from "prop-types";
import ProviderIcon from "@/shared/components/ProviderIcon";
import { cn } from "@/shared/utils/cn";
import { providerLogoSrc } from "../providerInfo";

/** Provider logo on a white chip: many of the marks are dark ink on transparent. */
export default function ProviderMark({ providerId, info, size = 20, className }) {
  const label = info?.textIcon || info?.name || providerId;
  return (
    <span
      aria-hidden
      className={cn("inline-flex shrink-0 items-center justify-center rounded-md border bg-white p-1 text-black", className)}
    >
      <ProviderIcon
        src={providerLogoSrc(providerId, info) || undefined}
        alt=""
        size={size}
        className="object-contain"
        fallbackText={String(label).slice(0, 2).toUpperCase()}
      />
    </span>
  );
}

ProviderMark.propTypes = {
  providerId: PropTypes.string.isRequired,
  info: PropTypes.object,
  size: PropTypes.number,
  className: PropTypes.string,
};
