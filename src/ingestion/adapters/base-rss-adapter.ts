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
        
        let category = "general";
        if (feed.category) {
          category = feed.category.replace(/^(livemint|business_standard):/i, "");
        }
        try {
          const match = link.match(/https?:\/\/(?:www\.)?(?:livemint\.com|business-standard\.com)(\/[^?#]+)/i);
          if (match) {
            const path = match[1];
            const parts = path.split("/").filter(Boolean);
            if (parts.length > 1) {
              const categoryParts = parts.slice(0, -1)
                .filter(part => {
                  const clean = part.trim();
                  if (/^\d+$/.test(clean)) return false;
                  if (/^[a-zA-Z0-9]{10,}$/.test(clean) && /[0-9]/.test(clean) && /[a-zA-Z]/.test(clean)) return false;
                  return true;
                })
                .map(part => {
                  const lower = part.toLowerCase();
                  return lower === "markets" ? "market" : lower;
                });
              if (categoryParts.length > 0) {
                category = categoryParts.join(":");
              }
            }
          }
        } catch {
          // Keep default category on parse failure
        }

        return {
          _id: buildArticleId(this.publisher, rawId),
          title,
          link,
          publishedDate: parseDate(item.pubDate ?? item.published ?? item.updated),
          category
        };
      })
      .filter((item): item is ArticleMetadata => item !== null);
  }
}
