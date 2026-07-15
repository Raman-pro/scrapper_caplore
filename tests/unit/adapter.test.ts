import { LiveMintAdapter } from "../../src/ingestion/adapters/livemint-adapter.js";
import { BusinessStandardAdapter } from "../../src/ingestion/adapters/business-standard-adapter.js";
import type { FeedDefinition } from "../../src/types.js";

const livemintFeed: FeedDefinition = {
  publisher: "livemint",
  category: "livemint:news",
  url: "https://example.com/rss"
};

const businessStandardFeed: FeedDefinition = {
  publisher: "business_standard",
  category: "business_standard:latest",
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

    const articles = new LiveMintAdapter().parseFeed(xml, livemintFeed);

    expect(articles).toHaveLength(1);
    expect(articles[0]).toMatchObject({
      _id: "livemint_117840",
      title: "Markets rise",
      link: "https://www.livemint.com/market/stock-market-news-117840.html",
      category: "livemint:news"
    });
    expect(articles[0].publishedDate?.toISOString()).toBe("2026-07-15T10:00:00.000Z");
  });

  it("extracts ID from URL when guid is also the full URL", () => {
    const xml = `
      <rss><channel>
        <item>
          <title>Trump considers wider Iran strike plans</title>
          <link>https://www.livemint.com/news/us-news/trump-considers-wider-iran-strike-plans-in-situation-room-meeting-to-pressure-tehran-on-nuclear-deal-report-11784121397304.html</link>
          <guid>https://www.livemint.com/news/us-news/trump-considers-wider-iran-strike-plans-in-situation-room-meeting-to-pressure-tehran-on-nuclear-deal-report-11784121397304.html</guid>
          <pubDate>Wed, 15 Jul 2026 12:00:00 GMT</pubDate>
        </item>
      </channel></rss>
    `;

    const articles = new LiveMintAdapter().parseFeed(xml, livemintFeed);

    expect(articles).toHaveLength(1);
    expect(articles[0]).toMatchObject({
      _id: "livemint_11784121397304",
      title: "Trump considers wider Iran strike plans",
      link: "https://www.livemint.com/news/us-news/trump-considers-wider-iran-strike-plans-in-situation-room-meeting-to-pressure-tehran-on-nuclear-deal-report-11784121397304.html",
      category: "livemint:news"
    });
  });
});

describe("BusinessStandardAdapter", () => {
  it("extracts ID from Business Standard URL", () => {
    const xml = `
      <rss><channel>
        <item>
          <title>US bill proposes 100% tariff on Indian goods</title>
          <link>https://www.business-standard.com/economy/news/us-bill-proposes-100-tariff-on-indian-goods-over-russian-oil-imports-126071501221_1.html</link>
          <guid>https://www.business-standard.com/economy/news/us-bill-proposes-100-tariff-on-indian-goods-over-russian-oil-imports-126071501221_1.html</guid>
          <pubDate>Wed, 15 Jul 2026 12:00:00 GMT</pubDate>
        </item>
      </channel></rss>
    `;

    const articles = new BusinessStandardAdapter().parseFeed(xml, businessStandardFeed);

    expect(articles).toHaveLength(1);
    expect(articles[0]).toMatchObject({
      _id: "business_standard_126071501221_1",
      title: "US bill proposes 100% tariff on Indian goods",
      link: "https://www.business-standard.com/economy/news/us-bill-proposes-100-tariff-on-indian-goods-over-russian-oil-imports-126071501221_1.html",
      category: "business_standard:latest"
    });
  });
});
