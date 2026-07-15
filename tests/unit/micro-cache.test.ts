import { MicroCache } from "../../src/ingestion/micro-cache.js";

describe("MicroCache", () => {
  it("stores the newest five ids per category", () => {
    const cache = new MicroCache();

    cache.update("livemint:news", ["a", "b", "c", "d", "e", "f"]);

    expect(cache.snapshot()).toEqual({
      "livemint:news": ["a", "b", "c", "d", "e"]
    });
    expect(cache.has("livemint:news", "a")).toBe(true);
    expect(cache.has("livemint:news", "f")).toBe(false);
  });
});
