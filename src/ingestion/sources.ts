import type { FeedDefinition } from "../types.js";

export const FEEDS: FeedDefinition[] = [
  {
    publisher: "livemint",
    category: "livemint:news",
    url: "https://www.livemint.com/rss/news"
  },
  {
    publisher: "livemint",
    category: "livemint:companies",
    url: "https://www.livemint.com/rss/companies"
  },
  {
    publisher: "business_standard",
    category: "business_standard:top_stories",
    url: "https://www.business-standard.com/rss/home_page_top_stories.rss"
  },
  {
    publisher: "business_standard",
    category: "business_standard:latest",
    url: "https://www.business-standard.com/rss/latest.rss"
  }
];
