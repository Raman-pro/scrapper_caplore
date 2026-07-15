import { LiveMintAdapter } from "../../src/ingestion/adapters/livemint-adapter.js";
import type { FeedDefinition } from "../../src/types.js";

const feed: FeedDefinition = {
  publisher: "livemint",
  category: "livemint:news",
  url: "https://example.com/rss"
};

describe("LiveMintAdapter", () => {
  it("normalizes RSS items into article metadata", () => {
    const xml = `
      <rss><channel>
        <item>
          <title>Markets rise</title>
          <link>https://www.livemint.com/market/stock-market-news-117840.html</link>
          <guid>117840</guid>
          <pubDate>Wed, 15 Jul 2026 10:00:00 GMT</pubDate>
        </item>
      </channel></rss>
    `;

    const articles = new LiveMintAdapter().parseFeed(xml, feed);

    expect(articles).toHaveLength(1);
    expect(articles[0]).toMatchObject({
      _id: "livemint_117840",
      title: "Markets rise",
      link: "https://www.livemint.com/market/stock-market-news-117840.html",
      category: "livemint:news"
    });
    expect(articles[0].publishedDate?.toISOString()).toBe("2026-07-15T10:00:00.000Z");
  });
});
