// Shim → re-export from new SQLite-based DB layer (src/lib/db/)
export {
  statsEmitter, trackPendingRequest, getActiveRequests,
  getActiveProviders,
  saveRequestUsage, saveRequestFailure, getUsageHistory, getUsageStats, getKeyUsage, getSystemUsageOverview, getChartData,
  getUsageByOwner, getUsageFacets, USAGE_STATUS_BUCKETS,
  appendRequestLog, getRecentLogs, getRequestLogsPage,
  saveRequestDetail, getRequestDetails, getRequestDetailById,
} from "@/lib/db/index.js";
