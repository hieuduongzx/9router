"use client";

import { useEffect, useState } from "react";
import PropTypes from "prop-types";
import { Play, Plus } from "lucide-react";

import { comboPricingTarget } from "@/lib/publishedModelsCatalog";
import { Input, ModelSelectModal, Select } from "@/shared/components";
import SubmitButton from "@/shared/components/Button";
import EmptyState from "@/shared/components/EmptyState";
import ManualMemberField from "@/shared/components/ManualMemberField";
import MemberOrderEditor from "@/shared/components/MemberOrderEditor";
import { Alert, AlertDescription } from "@/shared/components/ui/alert";
import { Button } from "@/shared/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/shared/components/ui/sheet";
import { Switch } from "@/shared/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/components/ui/tabs";
import { useMemberList } from "@/shared/hooks/useMemberList";
import { normalizeCapabilityOverrides } from "@/shared/utils/comboModelConfig";
import { describeMember, memberHealth } from "@/shared/utils/memberHealth";
import { notify } from "@/store/notificationStore";
import { normalizeDisabledMembers } from "open-sse/services/comboMembers.js";
import BehaviourFields from "./BehaviourFields";
import RateFields, { useRateDraft } from "./RateFields";
import { ROUTE_NAME_REGEX, STRATEGIES, effectiveStrategy, strategyMeta, testResultView } from "./routeOptions";
import RouteTestResult from "./RouteTestResult";
import StrategySettings from "./StrategySettings";

const nameProblem = (value) => {
  if (!value.trim()) return "Enter a route ID.";
  return ROUTE_NAME_REGEX.test(value.trim()) ? "" : "Use letters, numbers, hyphens, underscores and dots only.";
};

export default function RouteEditor({
  route,
  initialTab = "members",
  brands,
  connections,
  routeNames,
  savedStrategy,
  defaultStrategy,
  stickyLimit,
  published,
  canEditPricing,
  onClose,
  onSave,
  onTest,
}) {
  const [tab, setTab] = useState(initialTab);
  const [name, setName] = useState(route?.name || "");
  const [brand, setBrand] = useState(route?.modelProvider || "");
  const [errors, setErrors] = useState({});
  const list = useMemberList(route?.models, route?.disabledMembers);
  const [thinkingMode, setThinkingMode] = useState(route?.thinkingMode || "auto");
  const [overrides, setOverrides] = useState(() => normalizeCapabilityOverrides(route?.capabilityOverrides));
  // null until something is changed, so an untouched route keeps following the default.
  const [strategyDraft, setStrategyDraft] = useState(null);
  const [publish, setPublish] = useState(route ? published : true);
  const rate = useRateDraft(route);
  const [picking, setPicking] = useState(false);
  const [aliases, setAliases] = useState({});
  const [test, setTest] = useState(null);
  const [memberTests, setMemberTests] = useState({});
  const [saving, setSaving] = useState(false);

  const strategyValue = strategyDraft || savedStrategy || {};
  const strategy = effectiveStrategy(strategyValue, defaultStrategy);
  const context = { connections, routeNames };
  const publishable = Boolean(brand.trim()) && list.routed.length > 0;

  useEffect(() => {
    let alive = true;
    fetch("/api/models/alias")
      .then((response) => (response.ok ? response.json() : null))
      .then((body) => alive && body && setAliases(body.aliases || {}))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const changeStrategy = (patch) => {
    setStrategyDraft({ ...strategyValue, fallbackStrategy: strategy, ...patch });
    setTest(null);
  };

  /** The rate follows the route when its ID or brand changes. Throws on an invalid rate. */
  const pricingChange = (nextName, nextBrand) => {
    if (!canEditPricing) return null;
    const before = comboPricingTarget(route);
    const moved = before && (before.provider !== nextBrand.toLowerCase() || before.model !== nextName);
    const previousTarget = moved ? before : null;
    if (rate.mode === "reset") return { mode: "reset", previousTarget };
    if (rate.mode === "set") return { mode: "set", pricing: rate.pricing(), previousTarget };
    if (moved && route.pricingSource === "custom" && route.pricing) return { mode: "set", pricing: route.pricing, previousTarget };
    return null;
  };

  const save = async (event) => {
    event.preventDefault();
    const nextName = name.trim();
    const nextBrand = brand.trim();
    const problems = { name: nameProblem(name), brand: nextBrand ? "" : "Choose a brand." };
    if (problems.name || problems.brand) {
      setErrors(problems);
      return;
    }
    let pricing;
    try {
      pricing = pricingChange(nextName, nextBrand);
    } catch (reason) {
      setErrors({ form: reason.message });
      setTab("price");
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      await onSave({
        data: {
          name: nextName,
          models: list.members,
          modelProvider: nextBrand,
          thinkingMode,
          capabilityOverrides: overrides,
          disabledMembers: normalizeDisabledMembers(list.disabledMembers, list.members),
        },
        pricing,
        // A new route never picks up a setting left behind by a deleted one of the same name.
        strategy: strategyDraft || (route ? undefined : null),
        published: publish && publishable,
      });
    } catch (reason) {
      setErrors({ form: reason.message });
      setSaving(false);
    }
  };

  const runTest = async () => {
    const models = list.routed;
    setMemberTests({});
    setTest({ testing: true, strategy, models });
    const result = await onTest({ models, strategy, judgeModel: strategyValue.judgeModel || "" });
    setTest({ ...result, testing: false, strategy, models });
  };

  const testMember = async (member) => {
    const record = (result) => setMemberTests((current) => ({ ...current, [member]: result }));
    record({ state: "pending" });
    const result = await onTest({ models: [member], strategy: "fallback", judgeModel: "" });
    record(result.results?.[0] || { state: result.ok ? "success" : "failed", error: result.error || result.message });
  };

  const resultFor = (member) => {
    if (memberTests[member]) return testResultView(memberTests[member]);
    const index = test ? test.models.indexOf(member) : -1;
    if (index < 0) return null;
    return testResultView(test.testing ? { state: "pending" } : (test.results || []).find((item) => item.index === index));
  };

  const addMembers = (models) => {
    const values = [models].flat().map((model) => (typeof model === "string" ? model : model?.value || model?.name || "").trim());
    const own = route?.name || name.trim();
    if (values.includes(own)) notify.error("A route can't be a member of itself.");
    list.add(values.filter((value) => value !== own));
  };

  const rename = (index, next) => {
    setErrors((current) => ({ ...current, members: list.renameAt(index, next) ? "" : `${next} is already in this route.` }));
  };

  return (
    <>
      <Sheet open onOpenChange={(open) => !open && !saving && onClose()}>
        <SheetContent
          className="w-full gap-0 sm:max-w-[44rem]"
          onInteractOutside={(event) => event.preventDefault()}
          onOpenAutoFocus={(event) => {
            // Opening an existing route must not leave its ID selected, ready to be typed over.
            if (!route) return;
            event.preventDefault();
            event.currentTarget.focus();
          }}
        >
          <form noValidate onSubmit={save} className="flex min-h-0 flex-1 flex-col">
            <SheetHeader className="border-b-0 px-5 pb-4 pt-5 pr-14 sm:px-7">
              <SheetTitle className="text-xl font-semibold">{route ? "Edit route" : "Create route"}</SheetTitle>
              <SheetDescription>One public model name, answered by the members you put in order.</SheetDescription>
            </SheetHeader>

            <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-8 sm:px-7">
              <div className="grid grid-cols-1 gap-4 pt-1 sm:grid-cols-2">
                <Input
                  label="Route ID"
                  value={name}
                  onChange={(event) => {
                    setName(event.target.value);
                    setErrors((current) => ({ ...current, name: event.target.value ? nameProblem(event.target.value) : "" }));
                  }}
                  placeholder="claude-sonnet-5"
                  hint="The model name clients send."
                  error={errors.name}
                  disabled={saving}
                  spellCheck={false}
                  autoCapitalize="none"
                  autoFocus={!route}
                />
                <Select
                  label="Brand"
                  value={brand}
                  placeholder="Choose a brand"
                  onChange={(event) => {
                    setBrand(event.target.value);
                    setErrors((current) => ({ ...current, brand: "" }));
                  }}
                  hint={brands.length > 0 ? "Shown as the model's owner." : "Add a brand on the Brands tab first."}
                  error={errors.brand}
                  disabled={saving || (brands.length === 0 && !brand)}
                  options={[
                    ...(brand && !brands.some((item) => item.name === brand) ? [{ value: brand, label: `${brand} (legacy)` }] : []),
                    ...brands.map((item) => ({ value: item.name, label: item.name })),
                  ]}
                />
              </div>

              <Tabs value={tab} onValueChange={setTab} className="mt-6 gap-6">
                <TabsList>
                  <TabsTrigger value="members">Members</TabsTrigger>
                  <TabsTrigger value="behaviour">Behaviour</TabsTrigger>
                  {canEditPricing ? <TabsTrigger value="price">Price</TabsTrigger> : null}
                </TabsList>

                <TabsContent value="members" className="flex flex-col gap-8">
                  <section>
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                      <h3 className="text-sm font-semibold">Order</h3>
                      <Button type="button" variant="outline" size="sm" disabled={saving} onClick={() => setPicking(true)}>
                        <Plus /> Add models
                      </Button>
                    </div>
                    {list.members.length > 0 ? (
                      <MemberOrderEditor
                        members={list.members}
                        onChange={list.setMembers}
                        disabledMembers={list.disabledMembers}
                        onToggle={list.toggle}
                        onRename={rename}
                        onRemove={list.removeAt}
                        onTest={route ? testMember : undefined}
                        describe={(member) => describeMember(member, context)}
                        getStatus={(member) => memberHealth(member, context)}
                        getResult={resultFor}
                        busy={saving}
                      />
                    ) : (
                      <div className="rounded-lg border border-border">
                        <EmptyState
                          compact
                          title="No members yet"
                          description="Add the models that should answer for this route. The first one is tried first."
                        />
                      </div>
                    )}
                    {errors.members ? <p role="alert" className="mt-2 text-[13px] text-destructive">{errors.members}</p> : null}
                    <div className="mt-3">
                      <ManualMemberField onAdd={addMembers} disabled={saving} />
                    </div>
                  </section>

                  <section>
                    <Select
                      label="Routing"
                      value={strategy}
                      options={STRATEGIES}
                      onChange={(event) => changeStrategy({ fallbackStrategy: event.target.value })}
                      hint={strategyMeta(strategy).description}
                      disabled={saving}
                    />
                    {strategy === "fallback" ? null : (
                      <div className="mt-3 border-t border-border">
                        <StrategySettings
                          strategy={strategy}
                          value={strategyValue}
                          onChange={changeStrategy}
                          routeName={name.trim()}
                          firstMember={list.routed[0]}
                          connections={connections}
                          stickyLimit={stickyLimit}
                        />
                      </div>
                    )}
                  </section>

                  {route ? (
                    <section className="border-t border-border pt-5">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold">Test</h3>
                          <p className="mt-0.5 text-[13px] text-muted-foreground">Sends a short request through the order above, saved or not.</p>
                        </div>
                        <Button type="button" variant="outline" size="sm" disabled={saving || test?.testing || list.routed.length === 0} onClick={runTest}>
                          <Play /> Test route
                        </Button>
                      </div>
                      {test ? (
                        <div className="mt-4">
                          <RouteTestResult test={test} context={context} showMembers={false} />
                        </div>
                      ) : null}
                    </section>
                  ) : null}
                </TabsContent>

                <TabsContent value="behaviour">
                  <BehaviourFields
                    routedModels={list.routed}
                    thinkingMode={thinkingMode}
                    onThinkingChange={setThinkingMode}
                    overrides={overrides}
                    onOverridesChange={setOverrides}
                    disabled={saving}
                  />
                </TabsContent>

                {canEditPricing ? (
                  <TabsContent value="price">
                    <RateFields
                      rate={rate}
                      routeName={name.trim()}
                      billingKey={`${(brand.trim() || "brand").toLowerCase()}/${name.trim() || "route"}`}
                      disabled={saving}
                    />
                  </TabsContent>
                ) : null}
              </Tabs>
            </div>

            <div className="flex shrink-0 flex-col gap-3 border-t border-border px-5 py-4 sm:px-7">
              {errors.form ? (
                <Alert variant="destructive">
                  <AlertDescription>{errors.form}</AlertDescription>
                </Alert>
              ) : null}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="flex min-h-9 items-center gap-3 text-sm">
                  <Switch checked={publish && publishable} disabled={saving || !publishable} onCheckedChange={setPublish} aria-label="Published" />
                  <span>
                    <span className="block font-medium">Published</span>
                    {publishable ? null : <span className="block text-[13px] text-muted-foreground">Needs a brand and a member</span>}
                  </span>
                </label>
                <div className="flex items-center gap-2">
                  <Button type="button" variant="outline" disabled={saving} onClick={onClose}>Cancel</Button>
                  <SubmitButton type="submit" loading={saving}>{route ? "Save route" : "Create route"}</SubmitButton>
                </div>
              </div>
            </div>
          </form>
        </SheetContent>
      </Sheet>

      {picking ? (
        <ModelSelectModal
          isOpen
          onClose={() => setPicking(false)}
          onSelect={addMembers}
          onDeselect={list.remove}
          onSelectBatch={addMembers}
          onDeselectBatch={list.remove}
          activeProviders={connections.filter((item) => item.isActive !== false)}
          modelAliases={aliases}
          title="Add models"
          addedModelValues={list.members}
          closeOnSelect={false}
        />
      ) : null}
    </>
  );
}

RouteEditor.propTypes = {
  route: PropTypes.object,
  initialTab: PropTypes.oneOf(["members", "behaviour", "price"]),
  brands: PropTypes.array.isRequired,
  connections: PropTypes.array.isRequired,
  routeNames: PropTypes.instanceOf(Set).isRequired,
  savedStrategy: PropTypes.object,
  defaultStrategy: PropTypes.string,
  stickyLimit: PropTypes.number,
  published: PropTypes.bool,
  canEditPricing: PropTypes.bool,
  onClose: PropTypes.func.isRequired,
  onSave: PropTypes.func.isRequired,
  onTest: PropTypes.func.isRequired,
};
