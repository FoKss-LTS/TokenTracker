import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PricingCatalogCard } from "./PricingCatalogCard.jsx";
import { copy } from "../../lib/copy";
import { invalidateSessionInsightsCache } from "../../lib/api";
import { readLocalPricingStatus, refreshLocalPricing } from "../../lib/local-pricing";
import { LOCAL_USAGE_CHANGED_EVENT } from "../../lib/local-usage-transfer";

vi.mock("../../lib/local-pricing", () => ({
  readLocalPricingStatus: vi.fn(),
  refreshLocalPricing: vi.fn(),
}));
vi.mock("../../lib/api", () => ({
  invalidateSessionInsightsCache: vi.fn(),
}));

describe("PricingCatalogCard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    readLocalPricingStatus.mockResolvedValue({
      ok: true,
      source: "seed-snapshot",
      known_models: 2284,
      cached_at: "2026-05-26T11:12:29.761Z",
      manual_only: true,
    });
  });

  it("reads local pricing status on mount without triggering a remote refresh", async () => {
    render(<PricingCatalogCard />);
    await waitFor(() => expect(readLocalPricingStatus).toHaveBeenCalledTimes(1));
    expect(refreshLocalPricing).not.toHaveBeenCalled();
    expect(
      await screen.findByText(/2,284/),
    ).toBeInTheDocument();
  });

  it("triggers manual refresh on click, invalidates caches, and announces update", async () => {
    const dispatched = vi.fn();
    window.addEventListener(LOCAL_USAGE_CHANGED_EVENT, dispatched);
    refreshLocalPricing.mockResolvedValue({
      ok: true,
      source: "upstream",
      known_models: 2350,
      cached_at: "2027-01-02T12:00:00.000Z",
    });

    try {
      render(<PricingCatalogCard />);
      await waitFor(() => expect(readLocalPricingStatus).toHaveBeenCalled());
      fireEvent.click(screen.getByRole("button", { name: copy("settings.local_data.pricing.refresh") }));
      await waitFor(() => expect(refreshLocalPricing).toHaveBeenCalledTimes(1));
      expect(await screen.findByRole("status")).toHaveTextContent(
        copy("settings.local_data.pricing.updated", { count: (2350).toLocaleString() }),
      );
      expect(invalidateSessionInsightsCache).toHaveBeenCalledTimes(1);
      expect(dispatched).toHaveBeenCalledTimes(1);
    } finally {
      window.removeEventListener(LOCAL_USAGE_CHANGED_EVENT, dispatched);
    }
  });

  it("shows an error alert on failed refresh while keeping existing count", async () => {
    refreshLocalPricing.mockRejectedValue(new Error("pricing_refresh_failed"));
    render(<PricingCatalogCard />);
    expect(await screen.findByText(/2,284/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: copy("settings.local_data.pricing.refresh") }));
    expect(await screen.findByRole("alert")).toHaveTextContent(copy("settings.local_data.pricing.error"));
    expect(screen.getByText(/2,284/)).toBeInTheDocument();
    expect(invalidateSessionInsightsCache).not.toHaveBeenCalled();
  });
});
