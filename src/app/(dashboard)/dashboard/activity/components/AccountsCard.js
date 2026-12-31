"use client";

import PropTypes from "prop-types";
import { Card } from "@/shared/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/shared/components/ui/table";
import { formatAgo, formatCompact, formatMoney, formatPercent } from "@/shared/components/usageFormat";
import { requestsHref } from "./activityData";
import RequestCount from "./RequestCount";
import StatisticsButton from "./StatisticsButton";

const tokensOf = (user) => (Number(user.promptTokens) || 0) + (Number(user.completionTokens) || 0);

/** Who is sending traffic. A name opens that account's statistics, its count the requests. */
export default function AccountsCard({ users, period }) {
  const total = users.reduce((sum, user) => sum + tokensOf(user), 0);
  return (
    <Card className="min-w-0 gap-0 overflow-hidden py-0">
      <h2 className="px-5 pb-2 pt-5 text-base font-semibold sm:px-6">Accounts</h2>
      {users.length ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-full">Account</TableHead>
              <TableHead numeric className="max-sm:hidden">In flight</TableHead>
              <TableHead numeric>Requests</TableHead>
              <TableHead numeric className="@max-[58rem]:hidden">Input</TableHead>
              <TableHead numeric className="@max-[58rem]:hidden">Cached</TableHead>
              <TableHead numeric className="@max-[58rem]:hidden">Output</TableHead>
              <TableHead numeric className="max-sm:hidden">Tokens</TableHead>
              <TableHead numeric className="max-md:hidden">Share</TableHead>
              <TableHead numeric className="max-md:pr-5">Cost</TableHead>
              <TableHead numeric className="max-md:hidden">Last request</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.map((user) => (
              <TableRow key={user.id}>
                <TableCell className="w-full max-w-0">
                  <StatisticsButton entity={{ type: "user", id: user.id, name: user.username }} period={period} className="block font-medium">
                    {user.username}
                  </StatisticsButton>
                  <span className="block truncate text-sm text-muted-foreground" title={user.apiKeys.join(", ")}>{user.apiKeys.join(", ")}</span>
                </TableCell>
                <TableCell numeric className="max-sm:hidden">
                  {user.activeRequests > 0 ? (
                    <span className="inline-flex items-center gap-1.5 font-medium"><span aria-hidden className="size-2 rounded-full bg-success" />{user.activeRequests}</span>
                  ) : <span className="text-muted-foreground">0</span>}
                </TableCell>
                <TableCell numeric><RequestCount value={user.requests} href={requestsHref(period, { userId: user.id })} /></TableCell>
                <TableCell numeric className="text-muted-foreground @max-[58rem]:hidden">{formatCompact(user.promptTokens)}</TableCell>
                <TableCell numeric className="text-muted-foreground @max-[58rem]:hidden" title={user.cacheCreationTokens ? `${formatCompact(user.cacheCreationTokens)} written to cache` : undefined}>{formatCompact(user.cachedTokens)}</TableCell>
                <TableCell numeric className="text-muted-foreground @max-[58rem]:hidden">{formatCompact(user.completionTokens)}</TableCell>
                <TableCell numeric className="max-sm:hidden">{formatCompact(tokensOf(user))}</TableCell>
                <TableCell numeric className="text-muted-foreground max-md:hidden">{formatPercent(tokensOf(user), total)}</TableCell>
                <TableCell numeric className="font-semibold max-md:pr-5">{formatMoney(user.cost)}</TableCell>
                <TableCell numeric className="text-muted-foreground max-md:hidden">{formatAgo(user.lastRequest)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : (
        <p className="px-5 pb-8 pt-3 text-sm text-muted-foreground sm:px-6">No requests in this period.</p>
      )}
    </Card>
  );
}

AccountsCard.propTypes = { users: PropTypes.array.isRequired, period: PropTypes.string.isRequired };
