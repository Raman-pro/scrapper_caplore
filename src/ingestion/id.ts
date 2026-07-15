import { createHash } from "node:crypto";

function normalizeIdentifier(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 120);
}

export function buildArticleId(publisher: string, itemId: string): string {
  const normalized = normalizeIdentifier(itemId);
  if (normalized) {
    return `${publisher}_${normalized}`;
  }

  const hash = createHash("sha256").update(itemId).digest("hex").slice(0, 24);
  return `${publisher}_${hash}`;
}

export function deriveItemIdentifier(link: string, guid?: string): string {
  if (guid?.trim()) {
    return guid;
  }

  try {
    const url = new URL(link);
    const pathParts = url.pathname.split("/").filter(Boolean);
    return pathParts.at(-1) ?? link;
  } catch {
    return link;
  }
}
