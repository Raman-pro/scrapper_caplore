# Architectural Specification: Phase 4 AI Synthesis Pipeline (CAPLORE AI)

This document outlines the operational design, integration touchpoints, and systemic rules required to implement the AI briefing layer within the existing infrastructure. It serves as a structural blueprint for modifying the data models and orchestrating the background processing workers, now updated to include a **Three-Strike Retry Protocol**.

---

## 1. System Objective & Functional Overview

The purpose of Phase 4 is to establish a structured intelligence layer that sits above the raw scraped text. Instead of serving messy, unstructured article content directly to the frontend, this phase uses a dedicated background worker to process text through a Large Language Model (LLM).

The output must be compiled into high-density, granular data points that match the "AI Daily Brief" user interface cards and modal pop-ups exactly. The system must capture:

* **Routing Classifications:** Categorizing data into explicit structural tabs ('Market', 'Sectors', 'Pre-IPO').
* **Card Metadata:** Constructing short topic headings and assessing thematic market sentiment (Positive, Neutral, Negative).
* **Synthesized Summaries:** Providing micro-summaries of the factual event and an investor-focused impact takeaway.
* **Deep-Dive Aggregations:** Generating structured, multi-paragraph text payloads to populate the modal view when a user clicks for more details.

---

## 2. Integration and Pipeline State Transitions

Phase 4 integrates directly into the existing transaction queue without disrupting the Ingestion Engine or the Scraper Fleet. It introduces a sequential handoff by utilizing state flags and a retry counter in the main tracking table.

```text
[ Scraper Worker ] ──► Updates status to 'PENDING_AI'
                              │
                              ▼
[ AI Daemon Worker ] ──► Locks row via 'SKIP LOCKED'
                              │
                              ├──► Success ──► Writes to 'ai_daily_briefs', sets status to 'COMPLETED'
                              │
                              └──► Failure ──► Evaluates Retry Count
                                                    │
                                                    ├──► Attempt 1 to 3 ──► Increments counter, applies backoff, reverts to 'PENDING_AI'
                                                    │
                                                    └──► Attempt > 3    ──► Sets status to 'FAILED_AI' (Permanent Dead Letter State)

```

### The State Machine Workflow

1. **Scraper Hand-off:** When a background scraper successfully extracts full-text content, it transitions the row status attribute from `PROCESSING` to `PENDING_AI`.
2. **Concurrency Isolation:** Persistent AI daemon workers continuously poll the main table specifically looking for the `PENDING_AI` flag.
3. **Atomic Acquisition:** Workers lock rows using atomic database transactions (`FOR UPDATE SKIP LOCKED`). This ensures that multiple concurrent AI workers never process the same article or execute duplicate API requests simultaneously.
4. **Terminal Transitions:** Upon successful completion, the master row transitions to `COMPLETED`.

---

## 3. Database Architecture & Storage Layer

To maintain data integrity and support future prompt iterations, raw data must remain decoupled from synthesized text. The system introduces a separate serving table optimized for rapid time-series dashboard reads, while upgrading the main queue table to support retry tracking.

### Table Constraints and Structural Rules

* **Retry Tracking (Main Table Upgrade):** The master `articles` table must be updated to include an integer column (e.g., `ai_retry_count`) defaulting to `0` to track the lifecycle of failing LLM requests.
* **Relational Linkage:** The new `ai_daily_briefs` serving table uses a strict foreign key referencing the primary key of the master articles table, utilizing cascading rules to clean up dependencies if historical logs are deleted.
* **Enumeration Enforcement:** Specific columns like category tabs and sentiment markers must be strictly bound by standard constraints. The database must reject any text string that doesn’t match the predefined buckets.
* **Character Budgeting:** Strict length constraints are placed on columns intended for UI card visibility to prevent UI distortion, while the detailed pop-up brief is allocated a flexible, unconstrained text storage capacity.
* **Index Strategy:** The table implements a composite index matching the frontend query pattern—sorting by category tabs and descending chronological timestamps—ensuring dashboard updates fetch data with sub-millisecond latency.

---

## 4. Worker Execution Logic & Operational Safeguards

The background AI script runs as a persistent containerized process, executing single-article evaluations sequentially rather than batching payloads.

### Processing Rules for the Worker

* **Single-Item Isolation (1-by-1):** The worker evaluates exactly one article queue item per lifecycle iteration. This strategy eliminates context bleeding across corporate entities, ensures the LLM's output token limits are never exceeded, and guarantees that a formatting failure on one item won't crash adjacent queue items.
* **Deterministic Output Configuration:** The worker must configure the LLM API using strict JSON mode execution parameters. The operational temperature must be clamped to a very low setting (near zero) to suppress creativity and maximize analytical reproducibility.
* **Irrelevance Filtering (The Escape Hatch):** If the input text contains no material investment signal, the system must trigger an early exit indicator, record an execution note, and transition the article status out of the queue without creating a blank UI brief.

### The Three-Strike Retry Protocol (Dead Letter Queue Strategy)

To protect the system from infinite retry loops caused by API outages or permanently malformed text, the orchestration logic must implement a hard retry cap:

1. **Error Interception:** If a text processing operation encounters a network timeout, a rate limit, or an invalid JSON structural payload, the engine catches the error inside a secure loop block.
2. **Evaluation & Backoff:** The system checks the `ai_retry_count`. If the count is **under 3**, the worker increments the count by +1, logs the error, and reverts the task status back to `PENDING_AI`. A brief exponential sleep timer can be applied to give the API provider time to recover.
3. **Dead Letter Promotion (Strike 3):** If the worker attempts to process an article and it fails for the **4th time** (meaning the retry count has exceeded the 3-attempt limit), the system permanently changes the article's status to `FAILED_AI`.
4. **Queue Isolation:** Articles marked as `FAILED_AI` act as a "Dead Letter Queue." The automated workers will ignore them entirely, allowing your pipeline to continue processing fresh news seamlessly, while leaving a trail for human developers to manually review the broken data later.