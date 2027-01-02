import React, { useCallback, useEffect, useState } from "react";
import { AlertCircle, RefreshCw } from "lucide-react";
import { invalidateSessionInsightsCache } from "../../lib/api";
import { cn } from "../../lib/cn";
import { copy } from "../../lib/copy";
import { readLocalPricingStatus, refreshLocalPricing } from "../../lib/local-pricing";
import { LOCAL_USAGE_CHANGED_EVENT } from "../../lib/local-usage-transfer";
import { Button } from "../../ui/components/Button.jsx";
import { SectionCard, SettingsRow } from "./Controls.jsx";

function PricingNotice({ children, tone = "neutral" }) {
  const isError = tone === "error";
  return (
    <div
      className="flex items-start gap-3 rounded-lg border border-oai-gray-200 bg-oai-gray-50 p-4 text-sm leading-6 text-oai-gray-600 dark:border-oai-gray-800 dark:bg-oai-gray-900 dark:text-oai-gray-300"
      role={isError ? "alert" : "status"}
    >
      {isError ? <AlertCircle size={18} className="mt-0.5 shrink-0" aria-hidden /> : null}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

function formatPricingHint(pricing) {
  if (!pricing || !Number.isFinite(Number(pricing.known_models))) return undefined;
  const count = Number(pricing.known_models).toLocaleString();
  const cachedAt = typeof pricing.cached_at === "string" && Number.isFinite(Date.parse(pricing.cached_at))
    ? new Date(pricing.cached_at).toLocaleString()
    : "";
  const isCachedOrUpstream =
    pricing.source === "upstream" ||
    pricing.source === "disk-cache" ||
    pricing.source === "stale-cache";
  if (isCachedOrUpstream && cachedAt) {
    return copy("settings.local_data.pricing.status_cached", { count, time: cachedAt });
  }
  if (cachedAt) {
    return copy("settings.local_data.pricing.status_bundled", { count, time: cachedAt });
  }
  if (Number(pricing.known_models) > 0) {
    return copy("settings.local_data.pricing.status_count", { count });
  }
  return undefined;
}

export function PricingCatalogCard({ active = true }) {
  const [pricing, setPricing] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  const loadStatus = useCallback(async () => {
    try {
      const data = await readLocalPricingStatus();
      setPricing(data);
    } catch {
      // Quietly leave status blank if the local server cannot report pricing state.
    }
  }, []);

  useEffect(() => {
    if (!active) return;
    void loadStatus();
  }, [active, loadStatus]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    setError("");
    setStatus("");
    try {
      const data = await refreshLocalPricing();
      setPricing(data);
      invalidateSessionInsightsCache();
      window.dispatchEvent(new Event(LOCAL_USAGE_CHANGED_EVENT));
      setStatus(
        copy("settings.local_data.pricing.updated", {
          count: Number(data?.known_models || 0).toLocaleString(),
        }),
      );
    } catch (err) {
      if (err?.pricing) setPricing(err.pricing);
      setError(copy("settings.local_data.pricing.error"));
    } finally {
      setRefreshing(false);
    }
  }, []);

  return (
    <div className="space-y-4">
      <SectionCard
        title={copy("settings.local_data.pricing.title")}
        subtitle={copy("settings.local_data.pricing.subtitle")}
      >
        <SettingsRow
          label={copy("settings.local_data.pricing.catalog")}
          hint={formatPricingHint(pricing)}
          control={
            <Button
              variant="secondary"
              size="sm"
              disabled={refreshing}
              onClick={handleRefresh}
              className="gap-1.5"
            >
              <RefreshCw className={cn("h-3.5 w-3.5", refreshing && "animate-spin")} aria-hidden />
              <span>
                {refreshing
                  ? copy("settings.local_data.pricing.refreshing")
                  : copy("settings.local_data.pricing.refresh")}
              </span>
            </Button>
          }
        />
      </SectionCard>
      {error && <PricingNotice tone="error">{error}</PricingNotice>}
      {status && <PricingNotice>{status}</PricingNotice>}
    </div>
  );
}
