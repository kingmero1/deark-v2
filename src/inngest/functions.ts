import { inngest } from "./client";
import { failJob, finishJob, prepareJob, runJobPart, type JobKind, type JobPayload } from "@/lib/jobs";

/**
 * One durable function per job kind. Each part (a section of a draft, a batch of
 * pages) is its own step: a failure retries only that step, and no single step
 * runs long enough to hit a request time limit. Concurrency is capped per workspace
 * so one heavy user cannot starve others.
 */
const make = (kind: JobKind) =>
  inngest.createFunction(
    {
      id: `job-${kind}`,
      triggers: [{ event: `deark/${kind}` }],
      retries: 3,
      concurrency: [{ key: "event.data.workspaceId", limit: 2 }],
      onFailure: async ({ event, error }) => {
        await failJob(event.data.event.data as JobPayload, error);
      },
    },
    async ({ event, step }) => {
      const payload = event.data as JobPayload;
      const startedAt = await step.run("start", () => Date.now());
      const parts = await step.run("prepare", () => prepareJob(kind, payload));
      for (let i = 0; i < parts; i++) {
        await step.run(`part-${i}`, () => runJobPart(kind, payload, i, parts));
      }
      await step.run("finish", () => finishJob(kind, payload, startedAt));
    },
  );

export const functions = [make("extract_facts"), make("draft_document"), make("extract_requirements"), make("import_boq"), make("research")];
