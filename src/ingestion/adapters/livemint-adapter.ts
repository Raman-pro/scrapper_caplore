import { BaseRssAdapter } from "./base-rss-adapter.js";

export class LiveMintAdapter extends BaseRssAdapter {
  readonly publisher = "livemint" as const;
}
