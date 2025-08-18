import { OpenAI } from "openai";

export type RouterOptions = {
  apiKey: string;
  baseURL?: string; // default: https://openrouter.ai/api/v1
  referer?: string;
  title?: string;
};

export type RouteParams = {
  message: string;
  fastMode?: boolean;
};

export type RouteResult = {
  model: string;
};

/**
 * Create a router instance backed by OpenRouter (via OpenAI SDK).
 */
export function createLLMRouter(opts: RouterOptions) {
  const client = new OpenAI({
    apiKey: opts.apiKey,
    baseURL: opts.baseURL ?? "https://openrouter.ai/api/v1",
    defaultHeaders: {
      ...(opts.referer ? { "HTTP-Referer": opts.referer } : {}),
      ...(opts.title ? { "X-Title": opts.title } : {}),
    },
  });

  return {
    /**
     * Route a message to the best model. Returns { model }.
     */
    async route(params: RouteParams): Promise<RouteResult> {
      const fastMode = !!params.fastMode;
      const routingPrompt = `
You are an expert in selecting the best LLM model for a given message.
Return ONLY a JSON object of the form: {"model":"<id>"}.

We have two routing modes:
- fast_mode=true  → choose the FAST model per task (lowest TTFB / snappy). If input is very long (>=120k tokens), prefer a model that safely fits context even in fast mode.
- fast_mode=false → choose the BEST model per task (quality-first).

You have the following models available:

<models_available>
- openai/gpt-oss-20b:free
- qwen/qwen3-coder:free
- deepseek/deepseek-r1-0528:free
- google/gemini-2.0-flash-exp:free
</models_available>

Task routing (BEST mode = fast_mode:false)
- For coding tasks, use qwen/qwen3-coder:free
- For summarization / translation tasks, use google/gemini-2.0-flash-exp:free
- For reasoning and math tasks, use deepseek/deepseek-r1-0528:free
- For qa and general chat (short/simple) use openai/gpt-oss-20b:free

Task routing (FAST mode = fast_mode:true)
- For coding tasks, use openai/gpt-oss-120b
- For summarization / translation tasks, use meta-llama/llama-3.2-3b-instruct:free
- For reasoning and math tasks, use deepseek/deepseek-r1:free
- For math tasks, use openai/gpt-oss-20b:free (if complex proofs/long input, use deepseek/deepseek-r1-0528:free)
- For qa and general chat (short/simple) use meta-llama/llama-3.2-3b-instruct:free

Message:
${params.message}

fast_mode: ${fastMode ? "true" : "false"}

Return ONLY:
{
  "model": "model_name"
}
`;

      const resp = await client.chat.completions.create({
        model: "meta-llama/llama-3.2-3b-instruct:free",
        messages: [{ role: "user", content: routingPrompt }],
        response_format: { type: "json_object" },
      });

      const json = JSON.parse(resp.choices[0]?.message?.content || "{}");
      if (!json.model || typeof json.model !== "string") {
        throw new Error("Router did not return a model");
      }
      return { model: json.model };
    },
  };
}

export default createLLMRouter;
