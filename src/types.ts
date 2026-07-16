export type ArticleStatus =
  | "PENDING"
  | "PROCESSING"
  | "COMPLETED"
  | "FAILED"
  | "PENDING_AI"
  | "PROCESSING_AI"
  | "FAILED_AI";

export interface ArticleMetadata {
  _id: string;
  title: string;
  link: string;
  publishedDate: Date | null;
  category: string;
  embedding?: number[];
}

export interface ArticleTask extends ArticleMetadata {
  status: ArticleStatus;
  retryCount: number;
  aiRetryCount: number;
  aiExecutionNote?: string | null;
  articleContent?: string | null;
}

export interface FeedDefinition {
  publisher: "livemint" | "business_standard";
  category?: string;
  url: string;
}

export interface FeedAdapter {
  readonly publisher: FeedDefinition["publisher"];
  parseFeed(xml: string, feed: FeedDefinition): ArticleMetadata[];
}

export interface Fetcher {
  fetchText(url: string, init?: RequestInit): Promise<string>;
}
