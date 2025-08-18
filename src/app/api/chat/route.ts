import { OpenAI } from "openai";
import { env } from "@/config/env";

const openai = new OpenAI({
  baseURL: "https://openrouter.ai/api/v1",
  apiKey: env.OPENROUTER_API_KEY,
  defaultHeaders: {
    "HTTP-Referer": process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
    "X-Title": "nextjs-template",
  },
});

export async function POST(req: Request) {
  try {
    const { messages } = await req.json();
    if (!Array.isArray(messages) || messages.length === 0) {
      return new Response(JSON.stringify({ error: "Missing messages array" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    const lastMessage = messages[messages.length - 1];
    if (!lastMessage?.content) {
      return new Response(JSON.stringify({ error: "Last message content is required" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    // --- FAST mode detection (kept minimal) ---
    const raw = String(lastMessage.content);
    const fastMode = /^fast(\b|:|\s|-)/i.test(raw.trim());
    const cleaned = raw.replace(/^fast(\b|:|\s|-)+/i, "").trim();

    const routedModel = await llmRouter(cleaned, fastMode);
    const normalizedModel = normalizeModel(routedModel);

    const fallbackModel = "openai/gpt-oss-20b:free";
    let usedModel = normalizedModel;
    let answer = "";

    try {
      const response = await openai.chat.completions.create({
        model: usedModel,
        messages: [{ role: "user", content: cleaned }],
      });
      answer = response.choices?.[0]?.message?.content ?? "";
    } catch (err: unknown) {
      const status = (() => {
        if (typeof err === "object" && err !== null) {
          const obj = err as Record<string, unknown>;
          const s = obj.status;
          const c = obj.code;
          if (typeof s === "number" || typeof s === "string") return s;
          if (typeof c === "number" || typeof c === "string") return c;
        }
        return undefined;
      })();
      const message = (() => {
        if (typeof err === "string") return err;
        if (typeof err === "object" && err !== null) {
          const obj = err as Record<string, unknown>;
          if (typeof obj.message === "string") return obj.message;
        }
        return "";
      })();
      const is404 = status === 404 || /No endpoints found/i.test(String(message));
      if (is404 && usedModel !== fallbackModel) {
        usedModel = fallbackModel;
        const response = await openai.chat.completions.create({
          model: usedModel,
          messages: [{ role: "user", content: cleaned }],
        });
        answer = response.choices?.[0]?.message?.content ?? "";
      } else {
        throw err;
      }
    }

    return new Response(
      JSON.stringify({
        greeting:
          'Hello, How can I help you? For fast responses add "FAST" at the beginning of your prompt, otherwise do nothing',
        model: usedModel,
        routedModel,
        fastMode,
        answer,
      }),
      {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }
    );
  } catch (error: unknown) {
    console.log("Error occurred:", error);
    return new Response(
      JSON.stringify({ error: getErrorMessage(error) }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
}

// Keep your normalization exactly as you had it.
function normalizeModel(model: string): string {
  // Map unavailable/problematic models to closest supported defaults
  if (model === "google/gemini-2.0-flash-exp:free") {
    // Fallback to a widely available free model
    return "openai/gpt-oss-20b:free";
  }
  return model;
}

async function llmRouter(message: string, fastMode: boolean) {
  const routingPrompt = `
You are an expert in selecting the best LLM model for a given message.
Return ONLY a JSON object of the form: {"model":"<id>"}.

We have two routing modes:
- fast_mode=true  → choose the FAST model per task (lowest TTFB / snappy). If input is very long (>=120k tokens), prefer a model that safely fits context even in fast mode.
- fast_mode=false → choose the BEST model per task (quality-first).

You have the following models available:

<models_available>
- openai/gpt-oss-20b:free
  - 131,072 context length
  - Price: free
  - Time to first token: 0.40s
  - Throughput: 273 tokens/s

- qwen/qwen3-coder:free
  - 262,100 context length
  - Price: free
  - Time to first token: 7.39s
  - Throughput: 60.32 tokens/s

- deepseek/deepseek-r1-0528:free
  - 200,000 context length
  - Price: Free
  - Time to first token: 3.21s
  - Throughput: 46.3 tokens/s

- google/gemini-2.0-flash-exp:free
  - 1,048,576 context length
  - Price: Free
  - Time to first token: 1.36s
  - Throughput: 200.9 tokens/s
</models_available>

Task routing (BEST mode = fast_mode:false)
- For coding tasks, use qwen/qwen3-coder:free
- For summarization / translation tasks, use google/gemini-2.0-flash-exp:free
- For reasoning and math tasks, use deepseek/deepseek-r1-0528:free
- For qa and general chat (short/simple) use openai/gpt-oss-20b:free

Task routing (FAST mode = fast_mode:true)
- For coding tasks, use openai/gpt-oss-20b:free
- For summarization / translation tasks, use meta-llama/llama-3.2-3b-instruct:free
- For reasoning and math tasks, use deepseek/deepseek-r1:free
- For math tasks, use openai/gpt-oss-20b:free (if complex proofs/long input, use deepseek/deepseek-r1-0528:free)
- For qa and general chat (short/simple) use meta-llama/llama-3.2-3b-instruct:free

Here is the user's message:
<user_message>
${message}
</user_message>

fast_mode: ${fastMode ? "true" : "false"}

You need to return ONLY:
{
  "model": "model_name"
}
`;

  const response = await openai.chat.completions.create({
    model: "meta-llama/llama-3.2-3b-instruct:free",
    messages: [{ role: "user", content: routingPrompt }],
    response_format: { type: "json_object" },
  });

  const parsedResponse = JSON.parse(response.choices[0].message.content || "{}");
  return parsedResponse.model;
}

function getErrorMessage(err: unknown): string {
  if (typeof err === "string") return err;
  if (typeof err === "object" && err !== null) {
    const obj = err as Record<string, unknown>;
    if (typeof obj.message === "string") return obj.message;
  }
  return "Internal Server Error";
}
