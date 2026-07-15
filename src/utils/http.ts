import type { Fetcher } from "../types.js";

const DEFAULT_HEADERS: Record<string, string> = {
  "accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "accept-language": "en-US,en;q=0.9",
  "user-agent": "Mozilla/5.0 (compatible; NewsIngestionPipeline/0.1; +https://example.local/bot)"
};

// Removed "Host" and "Accept-Encoding"
const BUSINESS_STANDARD_HEADERS: Record<string, string> = {
  "Sec-Ch-Ua": "\"Not-A.Brand\";v=\"24\", \"Chromium\";v=\"146\"",
  "Sec-Ch-Ua-Mobile": "?0",
  "Sec-Ch-Ua-Platform": "\"macOS\"",
  "Accept-Language": "en-US,en;q=0.9",
  "Upgrade-Insecure-Requests": "1",
  "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Safari/537.36",
  "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7",
  "Sec-Fetch-Site": "none",
  "Sec-Fetch-Mode": "navigate",
  "Sec-Fetch-User": "?1",
  "Sec-Fetch-Dest": "document",
  "Priority": "u=0, i"
};

// Returns a native Headers object instead of a Record
export function buildRequestHeaders(url: string, initHeaders?: HeadersInit): Headers {
  // 1. Start with defaults
  const headers = new Headers(DEFAULT_HEADERS);
  
  // 2. Apply domain-specific headers (overwriting defaults case-insensitively)
  const hostname = new URL(url).hostname.replace(/^www\./, "");
  if (hostname === "business-standard.com") {
    for (const [key, value] of Object.entries(BUSINESS_STANDARD_HEADERS)) {
      headers.set(key, value); // .set() handles case-insensitivity automatically
    }
  }

  // 3. Apply user-provided headers last
  if (initHeaders) {
    const userHeaders = new Headers(initHeaders);
    userHeaders.forEach((value, key) => {
      headers.set(key, value);
    });
  }

  return headers;
}

export class HttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly url: string
  ) {
    super(message);
    this.name = "HttpError";
  }
}

export class FetchHttpClient implements Fetcher {
  async fetchText(url: string, init: RequestInit = {}): Promise<string> {
    const response = await fetch(url, {
      ...init,
      headers: buildRequestHeaders(url, init.headers)
    });

    if (!response.ok) {
      throw new HttpError(`HTTP ${response.status} while fetching ${url}`, response.status, url);
    }

    return response.text(); // This will now properly decompress the stream
  }
}