export interface WebSearchHit {
  title: string;
  url: string;
  content: string;
  score: number;
  publishedAt?: string;
}

export interface SearchProviderAdapter {
  id: string;
  label: string;
  search(query: string, limit?: number): Promise<WebSearchHit[]>;
  testConnection(): Promise<void>;
}
