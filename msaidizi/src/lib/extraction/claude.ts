import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { ExtractionSchema, SYSTEM_PROMPT, type Extraction } from "./schema";

export const MODEL = process.env.ANTHROPIC_MODEL || "claude-opus-5-5";

export class ExtractionError extends Error {}

export function aiConfigured() {
  return !!process.env.ANTHROPIC_API_KEY;
}

/**
 * Calls Claude once per tender. Text-layer PDFs are sent as page-marked text so page numbers and
 * quotes can be verified exactly; scanned PDFs are sent as the PDF itself (vision).
 */
export async function extractWithClaude(input: {
  pages: string[];
  pdfBase64: string | null;
  tenderTitle: string;
}): Promise<{ data: Extraction; usage: { input: number; output: number }; mode: "text" | "pdf" }> {
  if (!aiConfigured()) throw new ExtractionError("ANTHROPIC_API_KEY is not set on the server.");
  // Stay inside the serverless time limit (5 min): one request of at most ~4.5 min, one retry for quick failures.
  const client = new Anthropic({ timeout: 270_000, maxRetries: 1 });
  const mode: "text" | "pdf" = input.pdfBase64 ? "pdf" : "text";

  const content: Anthropic.Beta.BetaContentBlockParam[] =
    mode === "pdf"
      ? [
          { type: "document", source: { type: "base64", media_type: "application/pdf", data: input.pdfBase64! } },
          { type: "text", text: `Tender: ${input.tenderTitle}\nThis PDF appears to be scanned. Extract the facts and requirements. Page numbers are the PDF page numbers (1-based).` },
        ]
      : [
          {
            type: "text",
            text:
              `Tender: ${input.tenderTitle}\n\n` +
              input.pages.map((p, i) => `=== PAGE ${i + 1} ===\n${p}`).join("\n\n") +
              "\n\nExtract the facts and requirements.",
          },
        ];

  let response;
  try {
    // Server-side fallback: if the model declines (safety classifier), the API retries on a fallback model.
    response = await client.beta.messages.parse({
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      model: MODEL,
      max_tokens: 16000,
      system: SYSTEM_PROMPT,
      output_config: { effort: "high", format: zodOutputFormat(ExtractionSchema) },
      messages: [{ role: "user", content }],
    });
  } catch (e) {
    if (e instanceof Anthropic.APIConnectionTimeoutError) throw new ExtractionError("The AI took too long on this document. Try again, or upload the key sections (Bid Data Sheet and Section III) as a smaller PDF.");
    if (e instanceof Anthropic.AuthenticationError) throw new ExtractionError("The Claude API key was rejected.");
    if (e instanceof Anthropic.RateLimitError) throw new ExtractionError("Claude API rate limit reached. Try again in a minute.");
    if (e instanceof Anthropic.BadRequestError) throw new ExtractionError(`Claude API rejected the request: ${e.message}`);
    if (e instanceof Anthropic.APIError) throw new ExtractionError(`Claude API error ${e.status}: ${e.message}`);
    throw e;
  }

  if (response.stop_reason === "refusal") throw new ExtractionError("The model declined to process this document.");
  if (response.stop_reason === "max_tokens") throw new ExtractionError("The document is too long for one pass. Split it and try again.");
  const parsed = response.parsed_output;
  if (!parsed) throw new ExtractionError("The model output did not match the expected format.");

  return {
    data: ExtractionSchema.parse(parsed),
    usage: { input: response.usage.input_tokens, output: response.usage.output_tokens },
    mode,
  };
}
