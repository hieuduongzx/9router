"use client";

import { useMemo, useState } from "react";

import { PageActions } from "@/shared/components";
import { Alert, AlertDescription } from "@/shared/components/ui/alert";
import { Button } from "@/shared/components/ui/button";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/components/ui/tabs";
import { comboRoutedModels } from "open-sse/services/comboMembers.js";
import BrandsPanel, { BrandForm } from "./BrandsPanel";
import InputFallbackPanel from "./InputFallbackPanel";
import RouteEditor from "./RouteEditor";
import RoutesPanel from "./RoutesPanel";
import { useRouteData } from "./useRouteData";

export default function RoutesPage() {
  const data = useRouteData();
  const { routes, connections, settings, brands } = data;
  const [tab, setTab] = useState("routes");
  // { route, tab } while the editor is open; route is null for a new one.
  const [editor, setEditor] = useState(null);
  // { brand } while the brand form is open; brand is null for a new one.
  const [brandForm, setBrandForm] = useState(null);
  const [tests, setTests] = useState({});

  const context = useMemo(
    () => ({ connections, routeNames: new Set(routes.map((route) => route.name)) }),
    [connections, routes],
  );

  if (data.loading) {
    return (
      <div className="flex flex-col gap-4" aria-busy="true">
        <Skeleton className="h-10 w-72 max-w-full" />
        <Skeleton className="h-9 w-full max-w-xl" />
        <Skeleton className="h-96 w-full rounded-lg" />
      </div>
    );
  }

  const testRoute = async (route, options) => {
    const base = { strategy: options.strategy, models: comboRoutedModels(route) };
    setTests((current) => ({ ...current, [route.id]: { ...base, testing: true } }));
    const result = await data.testRoute(route, { ...options, models: base.models });
    setTests((current) => ({ ...current, [route.id]: { ...result, ...base, testing: false } }));
  };

  const saveRoute = async (change) => {
    const { route } = editor;
    const saved = await data.saveRoute(route, change);
    setTests((current) => ({ ...current, [saved.id]: undefined }));
    setEditor(null);
  };

  const createRoute = () => setEditor({ route: null, tab: "members" });
  const retry = (
    <Alert variant="destructive">
      <AlertDescription>
        <p>{data.error}</p>
        <Button variant="outline" size="sm" className="mt-1" onClick={data.refresh}>Try again</Button>
      </AlertDescription>
    </Alert>
  );
  if (data.error && routes.length === 0) return retry;

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <PageActions>
        {tab === "routes" && routes.length > 0 ? <Button onClick={createRoute}>Create route</Button> : null}
        {tab === "brands" && brands.length > 0 ? <Button onClick={() => setBrandForm({ brand: null })}>Add brand</Button> : null}
      </PageActions>

      {data.error ? retry : null}

      <Tabs value={tab} onValueChange={setTab} className="gap-6">
        <TabsList>
          <TabsTrigger value="routes">Routes</TabsTrigger>
          <TabsTrigger value="brands">Brands</TabsTrigger>
          <TabsTrigger value="inputs">Input fallback</TabsTrigger>
        </TabsList>
        <TabsContent value="routes" className="min-w-0">
          <RoutesPanel
            data={data}
            context={context}
            tests={tests}
            onTest={testRoute}
            onCreate={createRoute}
            onEdit={(route, editorTab) => setEditor({ route, tab: editorTab })}
          />
        </TabsContent>
        <TabsContent value="brands" className="min-w-0">
          <BrandsPanel
            brands={brands}
            routes={routes}
            onAdd={() => setBrandForm({ brand: null })}
            onEdit={(brand) => setBrandForm({ brand })}
            onChanged={data.refresh}
          />
        </TabsContent>
        <TabsContent value="inputs" className="min-w-0">
          <InputFallbackPanel value={settings.capacityAdapter} context={context} onChange={data.saveCapacityAdapter} />
        </TabsContent>
      </Tabs>

      {editor ? (
        <RouteEditor
          key={editor.route?.id || "new"}
          route={editor.route}
          initialTab={editor.tab}
          brands={brands}
          connections={connections}
          routeNames={context.routeNames}
          savedStrategy={editor.route ? data.strategies[editor.route.name] : undefined}
          defaultStrategy={data.defaultStrategy}
          stickyLimit={settings.comboStickyRoundRobinLimit || 1}
          published={editor.route ? data.publishedIds.has(editor.route.id) : false}
          canEditPricing={data.canEditPricing}
          onClose={() => setEditor(null)}
          onSave={saveRoute}
          onTest={(options) => data.testRoute(editor.route, options)}
        />
      ) : null}

      {brandForm ? (
        <BrandForm
          brand={brandForm.brand}
          onClose={() => setBrandForm(null)}
          onSaved={async () => {
            setBrandForm(null);
            await data.refresh();
          }}
        />
      ) : null}
    </div>
  );
}
