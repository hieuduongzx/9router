import PropTypes from "prop-types";

import { Badge } from "@/shared/components/ui/badge";
import { cn } from "@/shared/utils/cn";
import { formatRate } from "@/shared/utils/rates";

/** "−20%" beside the name of a model on sale. Nothing when there is no discount. */
export function DiscountBadge({ percent, className }) {
  if (!(percent > 0)) return null;
  return (
    <Badge className={cn("bg-tint-orange tabular-nums text-foreground", className)}>
      <span className="sr-only">Discount </span>
      {`−${percent}%`}
    </Badge>
  );
}

DiscountBadge.propTypes = { percent: PropTypes.number, className: PropTypes.string };

/** What a call is charged for one rate of a model, over the price before its discount. */
export default function ModelRate({ model, field }) {
  const list = model.listPricing?.[field];
  return (
    <>
      <span className="block">{formatRate(model.pricing?.[field])}</span>
      {model.discount > 0 && list > 0 ? (
        <span className="block text-xs font-normal text-muted-foreground">
          <span className="sr-only">Before discount </span>
          <s>{formatRate(list)}</s>
        </span>
      ) : null}
    </>
  );
}

ModelRate.propTypes = {
  model: PropTypes.shape({ pricing: PropTypes.object, listPricing: PropTypes.object, discount: PropTypes.number }).isRequired,
  field: PropTypes.string.isRequired,
};
