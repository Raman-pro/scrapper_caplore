import * as cheerio from "cheerio";

function normalizeWhitespace(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function collectText(value: unknown, candidates: string[] = []): string[] {
  if (!value || candidates.length >= 20) {
    return candidates;
  }

  if (typeof value === "string") {
    const text = normalizeWhitespace(value);
    if (text.length > 80) {
      candidates.push(text);
    }
    return candidates;
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      collectText(item, candidates);
    }
    return candidates;
  }

  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    for (const key of ["articleBody", "description", "body", "content", "text"]) {
      collectText(record[key], candidates);
    }

    for (const nested of Object.values(record)) {
      if (typeof nested === "object") {
        collectText(nested, candidates);
      }
    }
  }

  return candidates;
}

function parseJsonSafely(raw: string): unknown | null {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function extractFromJsonLd($: cheerio.CheerioAPI): string | null {
  const candidates: string[] = [];

  $('script[type="application/ld+json"]').each((_, script) => {
    const parsed = parseJsonSafely($(script).text());
    if (!parsed) {
      return;
    }

    const nodes = Array.isArray(parsed) ? parsed : [parsed];
    for (const node of nodes) {
      const graph = (node as { "@graph"?: unknown[] })?.["@graph"];
      const allNodes = graph ? [...nodes, ...graph] : nodes;

      for (const item of allNodes) {
        const record = item as Record<string, unknown>;
        const type = record["@type"];
        const types = Array.isArray(type) ? type : [type];
        if (types.includes("NewsArticle") || types.includes("Article")) {
          collectText(record.articleBody ?? record.description, candidates);
        }
      }
    }
  });

  return candidates.sort((a, b) => b.length - a.length)[0] ?? null;
}

function extractFromNextData($: cheerio.CheerioAPI): string | null {
  const raw = $("#__NEXT_DATA__").text();
  if (!raw) {
    return null;
  }

  const parsed = parseJsonSafely(raw);
  if (!parsed) {
    return null;
  }

  return collectText(parsed).sort((a, b) => b.length - a.length)[0] ?? null;
}

function extractFromHtml($: cheerio.CheerioAPI): string | null {
  const paragraphs = $("article p, main p, .article p, .story p, p")
    .map((_, element) => normalizeWhitespace($(element).text()))
    .get()
    .filter((text) => text.length > 40);

  const joined = normalizeWhitespace(paragraphs.join("\n\n"));
  return joined.length > 80 ? joined : null;
}

export function extractArticleContent(html: string): string | null {
  const $ = cheerio.load(html);
  return extractFromJsonLd($) ?? extractFromNextData($) ?? extractFromHtml($);
}
