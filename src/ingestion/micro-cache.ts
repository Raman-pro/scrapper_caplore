export class MicroCache {
  private readonly cache = new Map<string, Set<string>>();

  constructor(private readonly maxEntriesPerCategory = 5) {}

  has(category: string, id: string): boolean {
    return this.cache.get(category)?.has(id) ?? false;
  }

  isEmpty(category: string): boolean {
    return !this.cache.has(category) || this.cache.get(category)?.size === 0;
  }

  update(category: string, ids: string[]): void {
    this.cache.set(category, new Set(ids.slice(0, this.maxEntriesPerCategory)));
  }

  snapshot(): Record<string, string[]> {
    return Object.fromEntries(
      [...this.cache.entries()].map(([category, ids]) => [category, [...ids]])
    );
  }
}
