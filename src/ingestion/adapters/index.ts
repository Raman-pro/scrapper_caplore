import { BusinessStandardAdapter } from "./business-standard-adapter.js";
import { LiveMintAdapter } from "./livemint-adapter.js";
import type { FeedAdapter, FeedDefinition } from "../../types.js";

export function createAdapters(): Map<FeedDefinition["publisher"], FeedAdapter> {
  const adapters: Array<[FeedDefinition["publisher"], FeedAdapter]> = [
    ["livemint", new LiveMintAdapter()],
    ["business_standard", new BusinessStandardAdapter()]
  ];

  return new Map(adapters);
}
