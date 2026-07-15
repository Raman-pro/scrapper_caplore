import { XMLParser } from "fast-xml-parser";

export interface RssItem {
  title?: string;
  link?: string | { "#text"?: string; href?: string };
  guid?: string | { "#text"?: string };
  pubDate?: string;
  published?: string;
  updated?: string;
}

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "",
  textNodeName: "#text",
  trimValues: true
});

function asArray<T>(value: T | T[] | undefined): T[] {
  if (!value) {
    return [];
  }

  return Array.isArray(value) ? value : [value];
}

export function parseRssItems(xml: string): RssItem[] {
  const parsed = parser.parse(xml);
  const rssItems = parsed?.rss?.channel?.item;
  const atomEntries = parsed?.feed?.entry;
  return [...asArray<RssItem>(rssItems), ...asArray<RssItem>(atomEntries)];
}

export function readText(value: unknown): string | undefined {
  if (typeof value === "string") {
    return value.trim();
  }

  if (typeof value === "number" || typeof value === "bigint") {
    return String(value);
  }

  if (value && typeof value === "object" && "#text" in value) {
    const text = (value as { "#text"?: unknown })["#text"];
    return readText(text);
  }

  return undefined;
}

export function readLink(value: RssItem["link"]): string | undefined {
  if (typeof value === "string") {
    return value.trim();
  }

  if (value?.href) {
    return value.href.trim();
  }

  return value?.["#text"]?.trim();
}

export function parseDate(value: string | undefined): Date | null {
  if (!value) {
    return null;
  }

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}
