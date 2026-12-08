import "server-only";
import { experimental_transcribe as transcribe } from "ai";
import { openai } from "@ai-sdk/openai";

/**
 * Speech to text for the ask box. Provider is switchable:
 *   TRANSCRIBE_PROVIDER=openai (default) uses AI_MODEL_TRANSCRIBE (default gpt-4o-transcribe)
 *   TRANSCRIBE_PROVIDER=wispr uses Wispr Flow's API with WISPR_API_KEY
 * Audio arrives as 16 kHz mono WAV, which both accept.
 */
const VOCAB = "Business development: proposal, quotation, invoice, tender, bid, RFQ, ITT, BOQ, compliance matrix, technical envelope, commercial envelope, local content, NUPRC, NipeX, CAC, VAT, naira, pipeline, offshore, EPC.";

export async function speechToText(wav: Uint8Array, opts: { company?: string; clients?: string[] } = {}) {
  const provider = process.env.TRANSCRIBE_PROVIDER ?? "openai";
  const hint = [VOCAB, opts.company ? `Company: ${opts.company}.` : "", opts.clients?.length ? `Clients: ${opts.clients.slice(0, 40).join(", ")}.` : ""].join(" ").slice(0, 900);

  if (provider === "wispr") {
    const key = process.env.WISPR_API_KEY;
    if (!key) throw new Error("Voice input isn't configured.");
    const res = await fetch("https://platform-api.wisprflow.ai/api/v1/dash/api", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      // Only the documented fields; Wispr's optional "context" can add a dictionary later.
      body: JSON.stringify({ audio: Buffer.from(wav).toString("base64"), language: ["en"] }),
      signal: AbortSignal.timeout(60_000),
    });
    if (!res.ok) throw new Error(`Transcription failed (${res.status}).`);
    const data = (await res.json()) as { text?: string };
    return (data.text ?? "").trim();
  }

  const result = await transcribe({
    model: openai.transcription(process.env.AI_MODEL_TRANSCRIBE || "gpt-4o-transcribe"),
    audio: wav,
    providerOptions: { openai: { prompt: hint, language: "en" } },
    abortSignal: AbortSignal.timeout(60_000),
  });
  return result.text.trim();
}
