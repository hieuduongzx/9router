"use client";

import { useState } from "react";
import PropTypes from "prop-types";
import { ChevronDown, Copy, Ellipsis, LoaderCircle, Pencil, Play, Tag, Trash2 } from "lucide-react";

import { ModelSelectModal, SmartPolicyModal } from "@/shared/components";
import LobeProviderIcon from "@/shared/components/LobeProviderIcon";
import MemberIcon from "@/shared/components/MemberIcon";
import { DiscountBadge } from "@/shared/components/ModelRate";
import { readSmartPolicy, smartPolicyLabel } from "@/shared/components/SmartPolicyModal";
import { Button } from "@/shared/components/ui/button";
import { Checkbox } from "@/shared/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/shared/components/ui/dropdown-menu";
import { Switch } from "@/shared/components/ui/switch";
import { formatCompact, formatMoney } from "@/shared/components/usageFormat";
import { TableCell, TableRow } from "@/shared/components/ui/table";
import { cn } from "@/shared/utils/cn";
import { MODEL_CAPABILITIES, getEffectiveComboCapabilities, thinkingModeMeta } from "@/shared/utils/comboModelConfig";
import { formatRate, isFreePricing } from "@/shared/utils/modelPricing";
import { thinkingOptionsFor } from "./BehaviourFields";
import { STRATEGIES, describeRoute, effectiveStrategy, isPublishable, routerModelStatus, strategyMeta } from "./routeOptions";

const MAX_ICONS = 5;
// An unpublished route steps back until you point at it or tab into it. The
// switch and the actions keep full strength, so it can still be turned on.
const dimmed =
  "opacity-60 grayscale transition-[opacity,filter] group-hover/route:opacity-100 group-hover/route:grayscale-0 group-focus-within/route:opacity-100 group-focus-within/route:grayscale-0";
const cellButton =
  "-mx-2 min-w-0 rounded-md px-2 py-1 text-left outline-none transition-colors hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/60";

/** Members in the order they are tried, and what is wrong with the first broken one, on one line. */
function OrderSummary({ members, problem, skipped }) {
  if (members.length === 0) return <span className="text-sm text-muted-foreground">No members yet</span>;
  const shown = members.slice(0, MAX_ICONS);
  return (
    <span
      className="flex min-w-0 items-center gap-x-2 text-sm max-md:flex-wrap"
      title={problem ? `${problem.info.providerName || problem.info.title}: ${problem.health.label}` : undefined}
    >
      <span className="flex shrink-0 items-center gap-1.5">
        {shown.map(({ member, info, health }) => (
          <MemberIcon key={member} info={info} tone={health?.tone} size={18} />
        ))}
      </span>
      {members.length > MAX_ICONS ? <span className="text-muted-foreground">{`+${members.length - MAX_ICONS}`}</span> : null}
      <span className={cn("truncate text-foreground", problem ? "max-w-[70%] shrink-0" : "min-w-0")}>{members[0].info.title}</span>
      {skipped > 0 ? <span className="shrink-0 text-muted-foreground">{`${skipped} off`}</span> : null}
      {problem ? (
        <span
          className={cn("min-w-0 max-md:basis-full max-md:truncate md:hidden md:truncate @3xs:md:block", problem.health.tone === "error" ? "text-destructive" : "text-warning")}
        >
          {problem.health.label}
        </span>
      ) : null}
    </span>
  );
}

OrderSummary.propTypes = { members: PropTypes.array.isRequired, problem: PropTypes.object, skipped: PropTypes.number };

function RateValue({ route }) {
  if (!route.pricingTarget) return <span className="text-muted-foreground">Needs a brand</span>;
  if (route.pricing == null) return <span className="text-muted-foreground">Not set</span>;
  if (isFreePricing(route.pricing)) return <span>Free</span>;
  const summary = (pricing) => `${formatRate(pricing.input)} / ${formatRate(pricing.output)}`;
  if (!route.discount) return <span className="tabular-nums">{summary(route.pricing)}</span>;
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 tabular-nums md:flex-col md:items-end">
      <span className="whitespace-nowrap">{summary(route.pricing)}</span>
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs text-muted-foreground">
        <DiscountBadge percent={route.discount} />
        <span><span className="sr-only">Before discount </span><s>{summary(route.listPricing)}</s></span>
      </span>
    </span>
  );
}

RateValue.propTypes = { route: PropTypes.object.isRequired };

function RoutingMenu({ className, route, routedModels, strategy, saved, connections, onStrategyChange, onThinkingChange }) {
  const [dialog, setDialog] = useState("");
  const close = () => setDialog("");
  const thinking = thinkingModeMeta(route.thinkingMode);
  const router = strategy === "smart" ? routerModelStatus(saved.routerModel, connections) : null;
  const policy = readSmartPolicy(saved);
  const active = connections.filter((item) => item.isActive !== false);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger className={cn(cellButton, "flex items-center gap-2", className)} aria-label={`Routing for ${route.name}`}>
          <span className="flex min-w-0 flex-col text-sm 2xl:flex-row 2xl:gap-2">
            <span className="text-foreground">{strategyMeta(strategy).label}</span>
            {router && !router.ready ? <span className="text-destructive">Router not connected</span> : null}
            {thinking.value !== "auto" ? <span className="text-muted-foreground">{`Thinking: ${thinking.label}`}</span> : null}
          </span>
          <ChevronDown aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-60">
          <DropdownMenuLabel className="text-xs text-muted-foreground">Routing</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={strategy} onValueChange={(value) => value !== strategy && onStrategyChange({ fallbackStrategy: value })}>
            {STRATEGIES.map((item) => (
              <DropdownMenuRadioItem key={item.value} value={item.value}>{item.label}</DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
          {strategy === "fusion" ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuLabel className="truncate text-xs text-muted-foreground">{`Judge: ${saved.judgeModel || "first member"}`}</DropdownMenuLabel>
              <DropdownMenuItem onSelect={() => setDialog("judge")}>Choose judge</DropdownMenuItem>
              {saved.judgeModel ? <DropdownMenuItem onSelect={() => onStrategyChange({ judgeModel: "" })}>Use first member</DropdownMenuItem> : null}
            </>
          ) : null}
          {strategy === "smart" ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuLabel className="text-xs text-muted-foreground">
                <span className="block truncate">{`Router: ${saved.routerModel || "default"}`}</span>
                <span className="block truncate">{smartPolicyLabel(saved)}</span>
              </DropdownMenuLabel>
              <DropdownMenuItem onSelect={() => setDialog("router")}>Choose router model</DropdownMenuItem>
              {saved.routerModel ? <DropdownMenuItem onSelect={() => onStrategyChange({ routerModel: "" })}>Use default router</DropdownMenuItem> : null}
              <DropdownMenuItem onSelect={() => setDialog("policy")}>Change policy</DropdownMenuItem>
            </>
          ) : null}
          <DropdownMenuSeparator />
          <DropdownMenuLabel className="text-xs text-muted-foreground">Default thinking</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={thinking.value} onValueChange={onThinkingChange}>
            {thinkingOptionsFor(routedModels, route.thinkingMode).map((option) => (
              <DropdownMenuRadioItem key={option.value} value={option.value}>{option.label}</DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>

      {dialog === "judge" || dialog === "router" ? (
        <ModelSelectModal
          isOpen
          onClose={close}
          onSelect={(model) => {
            onStrategyChange({ [dialog === "judge" ? "judgeModel" : "routerModel"]: model?.value || "" });
            close();
          }}
          activeProviders={active}
          title={dialog === "judge" ? "Choose judge model" : "Choose router model"}
          kindFilter={dialog === "router" ? "systemone" : null}
          addedModelValues={[dialog === "judge" ? saved.judgeModel : saved.routerModel].filter(Boolean)}
          closeOnSelect
        />
      ) : null}
      {dialog === "policy" ? (
        <SmartPolicyModal
          isOpen
          onClose={close}
          comboName={route.name}
          currentPolicy={policy.policy}
          currentThreshold={policy.threshold}
          onSave={onStrategyChange}
        />
      ) : null}
    </>
  );
}

RoutingMenu.propTypes = {
  className: PropTypes.string,
  route: PropTypes.object.isRequired,
  routedModels: PropTypes.array.isRequired,
  strategy: PropTypes.string.isRequired,
  saved: PropTypes.object.isRequired,
  connections: PropTypes.array.isRequired,
  onStrategyChange: PropTypes.func.isRequired,
  onThinkingChange: PropTypes.func.isRequired,
};

export default function RouteRow({
  route,
  brand,
  context,
  saved = {},
  used,
  defaultStrategy,
  published,
  publishing,
  selected,
  testing,
  canEditPricing,
  onSelect,
  onPublish,
  onEdit,
  onEditRate,
  onStrategyChange,
  onThinkingChange,
  onTest,
  onCopy,
  onDelete,
}) {
  const { members, problem } = describeRoute(route, context);
  const routedModels = members.map((item) => item.member);
  const publishable = isPublishable(route);
  const strategy = effectiveStrategy(saved, defaultStrategy);
  const caps = getEffectiveComboCapabilities(route);
  const capabilities = MODEL_CAPABILITIES.filter(([key]) => caps[key]).map(([, label]) => label);
  const canPrice = canEditPricing && Boolean(route.pricingTarget);
  const dim = published ? undefined : dimmed;
  const order = <OrderSummary members={members} problem={problem} skipped={route.models.length - members.length} />;

  return (
    <TableRow data-state={selected ? "selected" : undefined} className="group/route [&>td]:py-1.5">
      <TableCell className="w-10 max-md:pt-4 max-md:align-top">
        <Checkbox checked={selected} onCheckedChange={onSelect} aria-label={`Select ${route.name}`} />
      </TableCell>
      <TableCell className="max-md:max-w-0 max-md:w-full md:w-px 2xl:w-[26%]">
        <button type="button" onClick={() => onEdit("members")} title={route.modelProvider ? `${route.name}, ${route.modelProvider}` : route.name} className={cn(cellButton, "flex items-center gap-3 max-md:max-w-full", dim)}>
          <LobeProviderIcon iconKey={brand?.iconKey} name={route.modelProvider || route.name} className="size-6" />
          <span className="flex min-w-0 text-sm max-md:flex-col md:items-baseline md:gap-2">
            <span className="min-w-0 font-semibold text-foreground max-md:whitespace-normal max-md:break-words md:max-w-64 md:truncate">{route.name}</span>
            <span className={cn("truncate md:shrink-0", route.modelProvider ? "text-muted-foreground md:max-2xl:hidden" : "text-destructive")}>
              {route.modelProvider || "No brand"}
            </span>
          </span>
        </button>
        <div className={cn("mt-1 min-w-0 md:hidden", dim)}>{order}</div>
        <p className={cn("mt-1 text-sm text-muted-foreground md:hidden", dim)}>
          <span>{strategyMeta(strategy).label}</span>
          <span aria-hidden>, </span>
          <RateValue route={route} />
          {used?.requests > 0 ? <><span aria-hidden>, </span><span>{formatCompact(used.requests)}</span> <span>requests in 24h</span></> : null}
        </p>
      </TableCell>
      <TableCell className="max-w-0 max-md:hidden md:w-full 2xl:w-[30%]">
        <button type="button" onClick={() => onEdit("members")} aria-label={`Edit member order of ${route.name}`} className={cn(cellButton, "@container block w-[calc(100%+1rem)]", dim)}>
          {order}
        </button>
      </TableCell>
      <TableCell className="max-md:hidden">
        <RoutingMenu
          className={dim}
          route={route}
          routedModels={routedModels}
          strategy={strategy}
          saved={saved}
          connections={context.connections}
          onStrategyChange={onStrategyChange}
          onThinkingChange={onThinkingChange}
        />
      </TableCell>
      <TableCell className="@max-[74rem]:hidden">
        <button type="button" onClick={() => onEdit("behaviour")} title={capabilities.join(", ")} aria-label={`Edit capabilities of ${route.name}`} className={cn(cellButton, "text-sm text-muted-foreground", dim)}>
          {capabilities.length > 0 ? (
            <>
              <span>{capabilities.slice(0, 2).join(", ")}</span>
              {capabilities.length > 2 ? <span>{` +${capabilities.length - 2}`}</span> : null}
            </>
          ) : (
            <span>None</span>
          )}
        </button>
      </TableCell>
      <TableCell numeric className="text-sm max-md:hidden @max-[56rem]:hidden">
        <span className={cn(dim, !used?.requests && "text-muted-foreground")} title={used?.requests ? `${formatMoney(used.cost)} in the last 24 hours` : undefined}>
          {used ? formatCompact(used.requests) : "—"}
        </span>
      </TableCell>
      <TableCell numeric className="text-sm max-md:hidden">
        {canPrice ? (
          <button type="button" onClick={onEditRate} title={route.pricingSource === "custom" ? "Set by you" : "Default rate"} aria-label={`Edit rate of ${route.name}`} className={cn(cellButton, "text-right", dim)}>
            <RateValue route={route} />
          </button>
        ) : (
          <span className={dim}><RateValue route={route} /></span>
        )}
      </TableCell>
      <TableCell className="align-middle max-md:px-1 max-md:align-top">
        <span className="inline-flex min-h-9 items-center" title={publishable ? undefined : "Needs a brand and at least one member that is on"}>
          <Switch
            checked={published}
            disabled={publishing || (!publishable && !published)}
            onCheckedChange={onPublish}
            aria-label={`Publish ${route.name}`}
          />
        </span>
      </TableCell>
      <TableCell className="text-right max-md:pl-0 max-md:pr-2 max-md:align-top">
        <span className="inline-flex items-center">
          <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-foreground @max-[52rem]:hidden" disabled={testing || routedModels.length === 0} onClick={onTest} title="Test" aria-label={`Test ${route.name}`}>
            {testing ? <LoaderCircle className="animate-spin" /> : <Play />}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label={`More actions for ${route.name}`}><Ellipsis /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              <DropdownMenuItem onSelect={() => onEdit("members")}><Pencil /> Edit</DropdownMenuItem>
              <DropdownMenuItem disabled={testing || routedModels.length === 0} onSelect={onTest}><Play /> Test</DropdownMenuItem>
              {canPrice ? <DropdownMenuItem onSelect={onEditRate}><Tag /> Set rate</DropdownMenuItem> : null}
              <DropdownMenuItem onSelect={onCopy}><Copy /> Copy route ID</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={onDelete}><Trash2 /> Delete</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </span>
      </TableCell>
    </TableRow>
  );
}

RouteRow.propTypes = {
  route: PropTypes.object.isRequired,
  brand: PropTypes.object,
  context: PropTypes.object.isRequired,
  saved: PropTypes.object,
  used: PropTypes.shape({ requests: PropTypes.number, cost: PropTypes.number }),
  defaultStrategy: PropTypes.string,
  published: PropTypes.bool,
  publishing: PropTypes.bool,
  selected: PropTypes.bool,
  testing: PropTypes.bool,
  canEditPricing: PropTypes.bool,
  onSelect: PropTypes.func.isRequired,
  onPublish: PropTypes.func.isRequired,
  onEdit: PropTypes.func.isRequired,
  onEditRate: PropTypes.func.isRequired,
  onStrategyChange: PropTypes.func.isRequired,
  onThinkingChange: PropTypes.func.isRequired,
  onTest: PropTypes.func.isRequired,
  onCopy: PropTypes.func.isRequired,
  onDelete: PropTypes.func.isRequired,
};
