import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { env, logger } from "@inboxly/shared";
import { PromptTasks, type StructuredRequest, type Tier } from "./base";

/**
 * Claude implementation. Structured output via a forced tool call whose input
 * schema is generated from the Zod schema; the result is then validated by Zod.
 * One repair attempt on validation failure, then a hard error (fail safe, never guess).
 */
export class AnthropicTasks extends PromptTasks {
  readonly name = "anthropic";
  private client: Anthropic;

  constructor(apiKey = env().ANTHROPIC_API_KEY) {
    if (!apiKey) throw new Error("ANTHROPIC_API_KEY is not set (or use LLM_PROVIDER=mock)");
    super();
    this.client = new Anthropic({ apiKey });
  }

  private model(tier: Tier): string {
    return tier === "fast" ? env().LLM_FAST_MODEL : env().LLM_STRONG_MODEL;
  }

  protected async structured<S extends z.ZodTypeAny>(opts: StructuredRequest<S>): Promise<z.infer<S>> {
    const inputSchema = z.toJSONSchema(opts.schema, { target: "draft-7" }) as Record<string, unknown>;
    delete inputSchema.$schema;

    const messages: Anthropic.MessageParam[] = [{ role: "user", content: opts.user }];

    for (let attempt = 0; attempt < 2; attempt++) {
      const started = Date.now();
      const res = await this.client.messages.create({
        model: this.model(opts.tier),
        max_tokens: opts.maxTokens ?? 2000,
        system: opts.system,
        messages,
        tools: [
          {
            name: opts.toolName,
            description: `Return the ${opts.toolName} result.`,
            input_schema: inputSchema as Anthropic.Tool.InputSchema,
          },
        ],
        tool_choice: { type: "tool", name: opts.toolName },
      });

      const block = res.content.find((c) => c.type === "tool_use");
      logger.debug(
        { task: opts.toolName, model: res.model, ms: Date.now() - started, usage: res.usage, attempt },
        "llm call",
      );
      if (!block || block.type !== "tool_use") throw new Error(`${opts.toolName}: model returned no tool call`);

      const parsed = opts.schema.safeParse(block.input);
      if (parsed.success) return parsed.data;

      // Repair attempt: show the model exactly what was wrong.
      messages.push({ role: "assistant", content: res.content });
      messages.push({
        role: "user",
        content: [
          {
            type: "tool_result",
            tool_use_id: block.id,
            is_error: true,
            content: `Invalid output: ${parsed.error.message}. Call the tool again with valid input.`,
          },
        ],
      });
    }
    throw new Error(`${opts.toolName}: output failed validation twice`);
  }
}
