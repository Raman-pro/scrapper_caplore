### Architectural Update Specification: Semantic Deduplication via pgvector

#### 1. The Core Necessity

The current architecture filters out exact duplicates perfectly using unique namespaced identifiers (`_id`). However, it remains vulnerable to **Semantic Duplicates**—situations where multiple publishers cover the exact same news story using slightly different headlines (e.g., *"RBI warns on crypto tax evasion"* vs. *"Central bank limits cryptocurrency trading"*).

Without semantic deduplication, these articles generate unique identifiers, bypass the micro-cache, enter the PostgreSQL queue as independent `PENDING` rows, and force the Scraper Fleet to waste bandwidth, processing power, and IP reputation pulling redundant content. The system requires a mechanism to catch and discard these thematic duplicates before they ever touch the scraping queue.

---

#### 2. Key Constraints & Data Target Selection

* **Target Field:** The vector embedding process must strictly target the **Title** (or a concatenated string of the Title and Description metadata available immediately in the raw XML feed). Check here for the description of rss xml feed
* **Pipeline Stage:** This evaluation must live entirely within the **Ingestion Engine (Producer)** during the 15-minute cron cycle, immediately following data normalization and preceding the database write step.

---

#### 3. Database Layer Requirements (PostgreSQL)

To support this capability natively without adding separate vector database infrastructure, the existing database layer must be upgraded with the following conditions:

* **Extension Activation:** The native `pgvector` extension must be enabled.
* **Schema Modification:** The central `articles` table requires a new column, `title_desc_embedding`, configured as a `vector` type. The dimensionality must strictly match the output vector length of the selected embedding model (e.g., 384 dimensions for lightweight, open-source models).
* **Index Deployment:** A Hierarchical Navigable Small World (`HNSW`) index (keeping 2 days gap) must be established on the `title_desc_embedding` column utilizing cosine distance operations (`vector_cosine_ops`) to maintain ultra-fast spatial search capabilities as the dataset grows.

---

#### 4. The Updated Ingestion Logic Sequence

For every normalized article processed during the ingestion cycle, the following execution sequence must be implemented:

1. **Local Vector Generation:** The Ingestion Engine uses a lightweight, open-source embedding model running locally via the runtime environment to generate a mathematical array (vector representation) of the incoming title metadata string.
2. **Time-Bound Space Limitation:** The system executes a native similarity query against the database. To minimize database read limits, this search space must be structurally constrained to evaluate rows from a narrow temporal window (e.g., only comparing against articles published within the last 2 days).
3. **Geometric Similarity Calculation:** The query calculates the mathematical cosine distance between the incoming vector array and all stored vectors within the specified time window.
4. **Threshold Evaluation & Short-Circuit:** The engine evaluates the highest similarity score against a configurable mathematical threshold (optimized around 0.85) (make sure to add this in .env so it can be changed):
* **Condition A (Match > Threshold):** The article is flagged as a semantic duplicate. The iteration drops the item completely, short-circuiting before any write operations occur.
* **Condition B (Match ≤ Threshold):** The article is unique. The engine writes the complete metadata payload **along with the calculated vector array string** to the `articles` table with a status of `PENDING`, safely entering the active queue for the Scraper Fleet.