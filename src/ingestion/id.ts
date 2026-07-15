import { createHash } from "node:crypto";

function normalizeIdentifier(value: string): string {
  const cleanValue = value.split("?")[0].split("#")[0].trim();

  // Try to match a trailing numeric ID pattern before the file extension (e.g. -11784121397304.html or -126071501221_1.html)
  const match = cleanValue.match(/-([0-9_]+)\.html?$/i);
  if (match) {
    return match[1];
  }

  // If the value is already a numeric/underscore string (like a guid ID)
  if (/^[0-9_]+$/.test(cleanValue)) {
    return cleanValue;
  }

  return cleanValue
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
