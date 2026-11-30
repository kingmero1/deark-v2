import { inngest } from "./client";
import { runJob, type JobKind, type JobPayload } from "@/lib/jobs";

/** One durable function per job kind; concurrency is capped per workspace so one heavy user cannot starve others. */
const make = (kind: JobKind) =>
  inngest.createFunction(
    {
      id: `job-${kind}`,
      triggers: [{ event: `deark/${kind}` }],
      retries: 2,
      concurrency: [{ key: "event.data.workspaceId", limit: 2 }],
    },
    async ({ event, step }) => {
      await step.run(kind, () => runJob(kind, event.data as JobPayload));
    },
  );

export const functions = [make("extract_facts"), make("draft_document"), make("extract_requirements"), make("import_boq")];
