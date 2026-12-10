import Link from "next/link";
import { LegalPage, Mail } from "@/components/legal-page";
import { LEGAL } from "@/lib/legal";

export const metadata = { title: "Cancellation and refunds", description: "How to cancel DEARK AI and when you get a refund." };

const ul = "list-disc space-y-1.5 pl-6";

export default function CancellationPage() {
  return (
    <LegalPage
      current="/cancellation"
      title="Cancellation and refunds"
      intro={<p>You can cancel at any time in one click, from <strong>Settings → Plan</strong> in the app. No phone calls, no forms.</p>}
      sections={[
        { id: "trial", heading: "Free trial", body: <ul className={ul}>
          <li>Without a card: the trial simply ends and your workspace moves to the Free plan. Nothing to cancel, nothing charged.</li>
          <li>With a card: we email you 3 days before the trial ends. Cancel before the trial ends and you are never charged.</li>
          <li>If you forget and are charged for the first month, email us within 7 days and we refund it in full.</li>
        </ul> },
        { id: "monthly", heading: "Monthly plans", body: <p>Cancelling stops the next renewal. You keep your plan until the end of the month you&apos;ve paid for, then move to Free. We don&apos;t refund part-used months, except where the law requires it.</p> },
        { id: "annual", heading: "Yearly plans", body: <p>You can get a full refund within 14 days of paying for a yearly plan. After that, cancelling stops the next renewal and you keep the plan until the year ends.</p> },
        { id: "after", heading: "What happens to your work", body: <p>Moving to Free never deletes anything. Your documents, clients, research and business profile stay, and you can still open and export them. Only new drafting is limited to the Free allowance.</p> },
        { id: "refunds", heading: "How refunds are paid", body: <p>Refunds go back to the card you paid with through Paystack, usually within 5–10 working days depending on your bank. Ask for one at <Mail to={LEGAL.supportEmail} /> with your account email; you don&apos;t need to give a reason within the windows above.</p> },
        { id: "more", heading: "Changing plans", body: <p>Switching to another plan, or between monthly and yearly, takes effect at once: you pay for the new plan and we refund the unused part of the old one to your card. See the <Link href="/terms" className="text-brand hover:underline">terms of service</Link> for the full rules.</p> },
      ]}
    />
  );
}
