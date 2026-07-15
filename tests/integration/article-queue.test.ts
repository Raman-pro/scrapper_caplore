import { randomUUID } from "node:crypto";
import { loadConfig } from "../../src/config/env.js";
import { runMigrations } from "../../src/db/migrate.js";
import { createPool } from "../../src/db/pool.js";
import { ArticleQueue } from "../../src/queue/article-queue.js";

const maybeDescribe =
  process.env.DATABASE_URL && process.env.RUN_DB_INTEGRATION === "1" ? describe : describe.skip;

maybeDescribe("ArticleQueue integration", () => {
  it("deduplicates inserts and claims each pending task once", async () => {
    const config = loadConfig();
    const pool = createPool(config);
    const queue = new ArticleQueue(pool);
    const id = `test_${randomUUID()}`;

    try {
      await runMigrations(pool);

      const inserted = await queue.enqueueMany([
        {
          _id: id,
          title: "Integration article",
          link: "https://example.com/integration",
          publishedDate: new Date("2026-07-15T00:00:00.000Z"),
          category: "test"
        },
        {
          _id: id,
          title: "Integration article",
          link: "https://example.com/integration",
          publishedDate: new Date("2026-07-15T00:00:00.000Z"),
          category: "test"
        }
      ]);

      expect(inserted).toBe(1);

      const claimed = await queue.claimNext();
      expect(claimed?._id).toBe(id);

      const secondClaim = await queue.claimNext();
      expect(secondClaim?._id).not.toBe(id);
    } finally {
      await pool.query("DELETE FROM articles WHERE _id = $1", [id]).catch(() => undefined);
      await pool.end();
    }
  });
});
