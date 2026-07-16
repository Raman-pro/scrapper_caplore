import type { AppConfig } from "../config/env.js";
import type { Logger } from "../config/logger.js";
import type { ArticleQueue } from "../queue/article-queue.js";
import { sleep } from "../utils/time.js";

export interface AiWorkerOptions {
  stopWhenIdle?: boolean;
}

export class AiWorker {
  private running = false;

  constructor(
    private readonly queue: ArticleQueue,
    private readonly config: Pick<AppConfig, "geminiApiKey" | "geminiModel">,
    private readonly logger?: Logger
  ) {}

  async start(options: AiWorkerOptions = {}): Promise<void> {
    if (!this.config.geminiApiKey || this.config.geminiApiKey === "mock-key") {
      this.logger?.warn("GEMINI_API_KEY is not configured or is mock-key. AI Worker will stop.");
      if (options.stopWhenIdle) return;
      throw new Error("GEMINI_API_KEY is required to start the AI Worker");
    }

    this.running = true;
    this.logger?.info("AI Synthesis Worker started");

    while (this.running) {
      const task = await this.queue.claimNextAiTask();
      if (!task) {
        if (options.stopWhenIdle) {
          this.logger?.info("No more AI tasks, stopping worker (idle)");
          return;
        }
        await sleep(1000);
        continue;
      }

      try {
        this.logger?.info({ id: task._id, title: task.title }, "Processing AI Brief");

        if (!task.articleContent) {
          throw new Error("Article has no scraped content to analyze");
        }

        const briefResult = await this.generateBrief(task.title, task.articleContent);

        if (!briefResult.is_investment_signal) {
          this.logger?.info({ id: task._id }, "No material investment signal found. Skipping brief creation.");
          await this.queue.skipAiTask(task._id, "Skipped: No material investment signal found.");
          continue;
        }

        // Validate types and length limits for the database constraints
        const category = briefResult.category;
        if (category !== "Market" && category !== "Sectors" && category !== "Pre-IPO") {
          throw new Error(`Invalid category tab returned: ${category}`);
        }

        const sentiment = briefResult.sentiment;
        if (sentiment !== "Positive" && sentiment !== "Neutral" && sentiment !== "Negative") {
          throw new Error(`Invalid sentiment returned: ${sentiment}`);
        }

        let heading = briefResult.heading || "";
        if (heading.length > 255) {
          this.logger?.warn({ id: task._id, len: heading.length }, "Heading exceeded 255 characters, truncating");
          heading = heading.slice(0, 255);
        }

        let summary = briefResult.summary || "";
        if (summary.length > 500) {
          this.logger?.warn({ id: task._id, len: summary.length }, "Summary exceeded 500 characters, truncating");
          summary = summary.slice(0, 500);
        }

        let impact = briefResult.impact || "";
        if (impact.length > 500) {
          this.logger?.warn({ id: task._id, len: impact.length }, "Impact exceeded 500 characters, truncating");
          impact = impact.slice(0, 500);
        }

        const detailedBrief = briefResult.detailed_brief || "";
        if (!detailedBrief) {
          throw new Error("Empty detailed brief returned");
        }

        await this.queue.completeAiTask(task._id, {
          category,
          heading,
          sentiment,
          summary,
          impact,
          detailedBrief
        });

        this.logger?.info({ id: task._id }, "AI Brief successfully synthesized and committed");
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        this.logger?.error({ id: task._id, error: errorMessage }, "Failed to synthesize AI Brief");

        // Three-Strike Retry Protocol
        if (task.aiRetryCount < 3) {
          this.logger?.warn(
            { id: task._id, attempt: task.aiRetryCount + 1 },
            "Requeuing AI task with backoff"
          );
          await this.queue.requeueAiTask(task._id, errorMessage);

          // Apply exponential backoff sleep (e.g. 2s, 4s, 8s, up to 30s)
          const backoffSecs = Math.min(2 * Math.pow(2, task.aiRetryCount), 30);
          await sleep(backoffSecs * 1000);
        } else {
          this.logger?.error(
            { id: task._id, attempt: task.aiRetryCount + 1 },
            "AI task failed 4 times. Transitioning to FAILED_AI (Dead Letter State)"
          );
          await this.queue.failAiTask(task._id, errorMessage);
        }
      }
    }
  }

  stop(): void {
    this.logger?.info("Stopping AI Worker...");
    this.running = false;
  }

  private async generateBrief(title: string, content: string) {
    const payload = {
      contents: [
        {
          role: "user",
          parts: [
            {
              text: `You are a senior financial analyst and investment researcher. Your task is to analyze financial news articles and extract high-density investment signals for a daily newsletter card UI and a detailed deep-dive popup modal. Return your analysis in the required JSON schema format.

Analyze this article:

Title: ${title}
Content:
${content}`
            }
          ]
        }
      ],
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema: {
          type: "OBJECT",
          properties: {
            is_investment_signal: {
              type: "BOOLEAN",
              description: "True if the article contains a material investment signal, false otherwise."
            },
            category: {
              type: "STRING",
              enum: ["Market", "Sectors", "Pre-IPO"],
              description: "Routing classification for the brief. If is_investment_signal is false, set to Market."
            },
            heading: {
              type: "STRING",
              description: "Short topic heading (max 255 chars). If is_investment_signal is false, set to empty string."
            },
            sentiment: {
              type: "STRING",
              enum: ["Positive", "Neutral", "Negative"],
              description: "Thematic market sentiment. If is_investment_signal is false, set to Neutral."
            },
            summary: {
              type: "STRING",
              description: "Micro-summary of the factual event (max 500 chars). If is_investment_signal is false, set to empty string."
            },
            impact: {
              type: "STRING",
              description: "Investor-focused impact takeaway (max 500 chars). If is_investment_signal is false, set to empty string."
            },
            detailed_brief: {
              type: "STRING",
              description: "Structured, multi-paragraph deep-dive modal content. If is_investment_signal is false, set to empty string."
            }
          },
          required: [
            "is_investment_signal",
            "category",
            "heading",
            "sentiment",
            "summary",
            "impact",
            "detailed_brief"
          ]
        },
        temperature: 0.0
      }
    };

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${this.config.geminiModel}:generateContent?key=${this.config.geminiApiKey}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
      }
    );

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Gemini API HTTP ${response.status}: ${errorText}`);
    }

    const data = await response.json() as {
      candidates?: Array<{
        content?: {
          parts?: Array<{
            text?: string;
          }>;
        };
      }>;
    };

    const contentString = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!contentString) {
      throw new Error("Empty response choice received from Gemini API");
    }

    try {
      return JSON.parse(contentString) as {
        is_investment_signal: boolean;
        category: string;
        heading: string;
        sentiment: string;
        summary: string;
        impact: string;
        detailed_brief: string;
      };
    } catch (parseError) {
      throw new Error(
        `Failed to parse structured JSON from LLM: ${parseError instanceof Error ? parseError.message : String(parseError)}`,
        { cause: parseError }
      );
    }
  }
}
