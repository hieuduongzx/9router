"use client";

import PropTypes from "prop-types";
import { CircleCheck, CircleMinus, CircleX, LoaderCircle } from "lucide-react";

import { describeMember } from "@/shared/utils/memberHealth";
import { cn } from "@/shared/utils/cn";
import { strategyMeta, testResultView } from "./routeOptions";

const MARKS = { success: CircleCheck, error: CircleX, muted: CircleMinus };
const COLORS = { success: "text-success", error: "text-destructive", muted: "text-muted-foreground" };

function ResultLine({ name, result }) {
  const view = testResultView(result) || { tone: "muted", label: "Not reached" };
  const Mark = view.busy ? LoaderCircle : MARKS[view.tone];
  return (
    <li className="flex min-w-0 items-start gap-2 text-[13px]">
      <Mark aria-hidden className={cn("mt-0.5 size-4 shrink-0", COLORS[view.tone], view.busy && "animate-spin")} />
      <span className="min-w-0 break-words">
        <span className="font-medium text-foreground">{name}</span>{" "}
        <span className={cn(view.tone === "error" ? "text-destructive" : "text-muted-foreground")}>{view.label}</span>
      </span>
    </li>
  );
}

ResultLine.propTypes = { name: PropTypes.string.isRequired, result: PropTypes.object };

/** Outcome of one route test. `test.models` are the members sent, in order. */
export default function RouteTestResult({ test, context, showMembers = true }) {
  const byIndex = new Map((test.results || []).map((result) => [result.index, result]));
  return (
    <div className="flex min-w-0 flex-col gap-3" aria-live="polite">
      <p className="text-sm">
        <span className="font-semibold">{`${strategyMeta(test.strategy).label} test`}</span>{" "}
        {test.testing ? (
          <span className="text-muted-foreground">Sending a short request to the members</span>
        ) : (
          <span className={test.ok ? "text-success" : "text-destructive"}>{test.error || test.message}</span>
        )}
      </p>
      {test.strategy === "smart" ? (
        <p className="text-[13px] text-muted-foreground">Members are tested in order. The router model is not part of this test.</p>
      ) : null}
      {showMembers || test.judge ? (
        <ul className="flex flex-col gap-1.5">
          {showMembers
            ? test.models.map((member, index) => (
                <ResultLine
                  key={`${member}-${index}`}
                  name={describeMember(member, context).title}
                  result={test.testing ? { state: "pending" } : byIndex.get(index)}
                />
              ))
            : null}
          {test.judge ? <ResultLine name={`Judge ${test.judge.model}`} result={test.judge} /> : null}
        </ul>
      ) : null}
    </div>
  );
}

RouteTestResult.propTypes = {
  test: PropTypes.object.isRequired,
  context: PropTypes.object.isRequired,
  showMembers: PropTypes.bool,
};
