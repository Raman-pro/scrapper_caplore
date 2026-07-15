import { BaseRssAdapter } from "./base-rss-adapter.js";

export class BusinessStandardAdapter extends BaseRssAdapter {
  readonly publisher = "business_standard" as const;
}
