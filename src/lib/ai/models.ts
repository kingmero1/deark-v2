import "server-only";
import { createOpenAI } from "@ai-sdk/openai";

/**
 * One place that maps each task to a model. Switching provider later means
 * changing this file (and adding that provider's SDK package), nothing else.
 */
const openai = createOpenAI({ apiKey: process.env.OPENAI_API_KEY });

export type Task = "draft" | "fast";

export const MODELS: Record<Task, { id: string; priceIn: number; priceOut: number }> = {
  draft: { id: process.env.AI_MODEL_DRAFT || "gpt-6.1-sol", priceIn: Number(process.env.AI_PRICE_DRAFT_IN ?? 12), priceOut: Number(process.env.AI_PRICE_DRAFT_OUT ?? 60) },
  fast: { id: process.env.AI_MODEL_FAST || process.env.AI_MODEL_DRAFT || "gpt-6.1-sol", priceIn: Number(process.env.AI_PRICE_FAST_IN ?? 12), priceOut: Number(process.env.AI_PRICE_FAST_OUT ?? 60) },
};

export const languageModel = (task: Task) => openai(MODELS[task].id);
export const embeddingModel = () => openai.embeddingModel(process.env.AI_MODEL_EMBED || "text-embedding-3-small");

export function costUsd(task: Task, tokensIn: number, tokensOut: number) {
  const m = MODELS[task];
  return (tokensIn * m.priceIn + tokensOut * m.priceOut) / 1_000_000;
}
