import { extractArticleContent } from "../../src/scraper/content-extractor.js";

describe("extractArticleContent", () => {
  it("extracts JSON-LD NewsArticle content", () => {
    const html = `
      <script type="application/ld+json">
        {
          "@type": "NewsArticle",
          "articleBody": "This is a long article body that contains enough text to be treated as the canonical content by the extraction logic. It has more than one sentence and should be preferred."
        }
      </script>
    `;

    expect(extractArticleContent(html)).toContain("canonical content");
  });

  it("extracts content from Next.js data", () => {
    const html = `
      <script id="__NEXT_DATA__" type="application/json">
        {"props":{"pageProps":{"article":{"content":"This Next.js payload includes the complete article content with enough text to pass the extraction threshold and be selected."}}}}
      </script>
    `;

    expect(extractArticleContent(html)).toContain("Next.js payload");
  });

  it("falls back to paragraph extraction", () => {
    const html = `
      <main>
        <p>This paragraph is intentionally long enough to be kept by the fallback extraction method for article pages.</p>
        <p>This second paragraph gives the fallback extractor enough combined content to return a useful article body.</p>
      </main>
    `;

    expect(extractArticleContent(html)).toContain("second paragraph");
  });
});
