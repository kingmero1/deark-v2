import "server-only";
import { generateText, Output, embed, embedMany } from "ai";
import type { z } from "zod";
import { languageModel, embeddingModel, costUsd, MODELS, type Task } from "./models";
import { supabaseAdmin } from "../supabase/admin";

export type Usage = { tokensIn: number; tokensOut: number; costUsd: number; model: string };

/** Structured generation with usage + cost accounted to an ai_jobs row. */
export async function aiObject<S extends z.ZodType>(args: {
  task: Task; schema: S; system: string; prompt: string; jobId?: string;
}): Promise<{ output: z.infer<S>; usage: Usage }> {
  const result = await generateText({
    model: languageModel(args.task),
    system: args.system,
    prompt: args.prompt,
    output: Output.object({ schema: args.schema }),
    maxRetries: 2,
  });
  const tokensIn = result.usage.inputTokens ?? 0;
  const tokensOut = result.usage.outputTokens ?? 0;
  const usage = { tokensIn, tokensOut, costUsd: costUsd(args.task, tokensIn, tokensOut), model: MODELS[args.task].id };
  if (args.jobId) await addUsage(args.jobId, usage);
  return { output: result.output as z.infer<S>, usage };
}

export async function aiText(args: { task: Task; system: string; prompt: string; jobId?: string }) {
  const result = await generateText({ model: languageModel(args.task), system: args.system, prompt: args.prompt, maxRetries: 2 });
  const tokensIn = result.usage.inputTokens ?? 0;
  const tokensOut = result.usage.outputTokens ?? 0;
  const usage = { tokensIn, tokensOut, costUsd: costUsd(args.task, tokensIn, tokensOut), model: MODELS[args.task].id };
  if (args.jobId) await addUsage(args.jobId, usage);
  return { text: result.text, usage };
}

export async function embedOne(text: string) {
  const { embedding } = await embed({ model: embeddingModel(), value: text });
  return embedding;
}

export async function embedBatch(texts: string[]) {
  if (texts.length === 0) return [];
  const { embeddings } = await embedMany({ model: embeddingModel(), values: texts });
  return embeddings;
}

export async function addUsage(jobId: string, u: Usage) {
  const db = supabaseAdmin();
  const { data } = await db.from("ai_jobs").select("tokens_in, tokens_out, cost_usd").eq("id", jobId).single();
  await db.from("ai_jobs").update({
    tokens_in: (data?.tokens_in ?? 0) + u.tokensIn,
    tokens_out: (data?.tokens_out ?? 0) + u.tokensOut,
    cost_usd: Number(data?.cost_usd ?? 0) + u.costUsd,
    model: u.model,
  }).eq("id", jobId);
}
