Here is a comprehensive Architectural Design Document (ADD) for your system. You can use this as your project's `README.md`, hand it to another developer, or include it in a system design portfolio.

---

# Architecture Design Document: Event-Driven News Ingestion Pipeline

## 1. Task Description & System Objectives

The objective is to build a highly resilient, horizontally scalable data ingestion and scraping pipeline. The system must reliably fetch XML/RSS and JSON feeds from disparate financial news sources (e.g., LiveMint, Business Standard), parse the metadata, deduplicate records with near-zero database overhead, and asynchronously extract the full-text article content.

Crucially, the system must be capable of processing massive historical backlogs (Bootstrap Mode) and high-frequency updates (Delta Mode) while actively evading rate limiters, Web Application Firewalls (WAFs), and IP bans using traffic shaping techniques.

## 2. Core Technologies

* **Runtime:** Node.js
* **Database & Message Broker:** PostgreSQL (utilizing native concurrency features)
* **Parsing:** `cheerio` (HTML/DOM parsing), `fast-xml-parser` (RSS/XML parsing)
* **Process Management:** PM2 (Cluster Mode)

---

## 3. System Architecture Breakdown

The architecture is decoupled into three distinct tiers: The Producer, The Broker, and The Consumers.

### Tier 1: The Ingestion Engine (The Producer)

A lightweight, stateless Cron process triggered every 15 minutes. It is responsible for fetching feeds, normalizing data, and queuing work.

* **The Adapter Pattern (Normalization):** Raw XML and JSON responses are passed through source-specific parsers. They are converted into a standardized Javascript object containing a universally unique, namespaced Primary Key (e.g., `livemint_117840...` or `bizstandard_126070...`).
* **Timestamp-Based Cutoff:** To prevent database read-heavy deduplication or keeping stale IDs in memory, the engine tracks the maximum `published_date` for each specific feed category.
* **Dual-Mode Processing:**
* **Bootstrap Mode:** If the database has no articles for a category (returning no maximum `published_date`), the engine seamlessly queues the entire feed for initial database seeding.
* **Delta Mode:** On subsequent 15-minute runs, the engine queries the database for the category's latest `published_date`. It iterates through the latest feed and, the moment it encounters an article with a `publishedDate` older than or equal to the latest `published_date` in the database, it triggers a loop break, immediately halting execution and bypassing database insertion for all subsequent older articles.

### Tier 2: The PostgreSQL Queue (The Broker)

Instead of introducing Redis or RabbitMQ, PostgreSQL acts as both permanent storage and a highly concurrent transactional task queue.

* **Unified Schema:** A single `articles` table tracks the entire data lifecycle. Key columns include the `_id` (Primary Key), `status` (Default: `PENDING`), `category`, and `article_content`.
* **High-Velocity Partial Indexing:** To ensure queue lookups remain $O(\log N)$ fast regardless of dataset size, a partial index is maintained explicitly for active tasks: `CREATE INDEX idx_active_tasks ON articles(_id) WHERE status IN ('PENDING', 'PROCESSING');`.
* **Atomic Task Claiming:** Workers fetch tasks using `SELECT ... FOR UPDATE SKIP LOCKED`. This guarantees that multiple concurrent scraper instances will never accidentally pull, process, or overwrite the same database row.

### Tier 3: The Scraper Fleet (The Consumers)

Persistent background worker threads that continuously drain the PostgreSQL queue at a controlled pace.

* **DOM-Bypass Extraction:** Instead of relying on fragile CSS selectors (which break during site redesigns), the scraper hunts for structured backend data payloads injected into the HTML, specifically targeting Next.js `__NEXT_DATA__` state blocks and SEO JSON-LD `NewsArticle` schemas.
* **Traffic Shaping (Jitter):** To mimic human browsing patterns and evade WAF detection, workers inject a randomized mathematical delay (e.g., between 2,500ms and 6,000ms) before requesting the next URL in the queue.
* **Self-Healing & Rate-Limit Evasion (Exponential Backoff):** If a worker triggers an upstream defense mechanism (`HTTP 429 Too Many Requests`), it gracefully catches the error. It reverts the task's database status back to `PENDING` (preventing data loss) and suspends its own execution loop, doubling its sleep time for every consecutive failure before re-engaging.

---

## 4. Data Flow Lifecycle

1. **Trigger:** The 15-minute Cron job fires.
2. **Fetch & Parse:** The engine downloads the XML feeds and normalizes them into standard objects.
3. **Filter:** The objects are compared against the database-determined latest `published_date`. Feeds are parsed until a matching or older date is found, breaking the iteration.
4. **Queue:** New articles are inserted into Postgres via an `ON CONFLICT DO NOTHING` query with a status of `PENDING`.
5. **Claim:** A Scraper Worker queries Postgres, locks a `PENDING` row, and updates its status to `PROCESSING`.
6. **Execute:** The Worker sends a WAF-evading HTTP request to the target URL and extracts the text payload from the internal JSON/Schema tags.
7. **Commit:** The Worker updates the Postgres row with the final text, marks the status as `COMPLETED`, adds a `scraped_at` timestamp, and executes a randomized Jitter sleep before seeking the next task.

## 5. Deployment Orchestration

The system is deployed via PM2 utilizing process isolation to maximize throughput without bottlenecking the single-threaded Node.js event loop.

* **`ingestion-cron`:** Runs as a single, isolated instance. Ensures feeds are only fetched once per interval.
* **`scraper-worker`:** Runs in PM2 `cluster` mode with `instances: N` (e.g., 3 to 5 workers), allowing concurrent scraping while relying on PostgreSQL's `SKIP LOCKED` mechanics to safely distribute the workload across the threads.