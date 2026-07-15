import { buildArticleId, deriveItemIdentifier } from "../id.js";
import { parseDate, parseRssItems, readLink, readText } from "../rss.js";
import type { ArticleMetadata, FeedAdapter, FeedDefinition } from "../../types.js";

export abstract class BaseRssAdapter implements FeedAdapter {
  abstract readonly publisher: FeedDefinition["publisher"];

  parseFeed(xml: string, feed: FeedDefinition): ArticleMetadata[] {
    return parseRssItems(xml)
      .map((item): ArticleMetadata | null => {
        const title = readText(item.title);
        const link = readLink(item.link);

        if (!title || !link) {
          return null;
        }

        const rawId = deriveItemIdentifier(link, readText(item.guid));
        return {
          _id: buildArticleId(this.publisher, rawId),
          title,
          link,
          publishedDate: parseDate(item.pubDate ?? item.published ?? item.updated),
          category: feed.category
        };
      })
      .filter((item): item is ArticleMetadata => item !== null);
  }
}
