import Link from "next/link";
import { LegalPage, Mail } from "@/components/legal-page";
import { LEGAL } from "@/lib/legal";

export const metadata = { title: "Support", description: "Get help with DEARK AI." };

const ul = "list-disc space-y-1.5 pl-6";

export default function SupportPage() {
  return (
    <LegalPage
      current="/support"
      title="Support"
      intro={<p>Email <Mail to={LEGAL.supportEmail} /> and a person will reply, usually within one working day (Monday to Friday, West Africa Time). Enterprise workspaces get priority.</p>}
      sections={[
        { id: "fast", heading: "Getting a fast answer", body: <ul className={ul}>
          <li>Send from the email address you sign in with.</li>
          <li>Tell us which document or page, what you expected and what happened. A screenshot helps.</li>
          <li>Never send your password. We will never ask for it.</li>
        </ul> },
        { id: "inapp", heading: "Help inside the app", body: <p>Press <strong>Ask Noah</strong> (or Ctrl/Cmd + K) on any page to ask how something works or to have Noah start a task for you.</p> },
        { id: "billing", heading: "Billing and cancelling", body: <p>Change or cancel your plan in <strong>Settings → Plan</strong>. For refunds, see the <Link href="/cancellation" className="text-brand hover:underline">cancellation and refund policy</Link>.</p> },
        { id: "data", heading: "Your data", body: <p>To download or delete your data, or for any privacy question, see the <Link href="/privacy" className="text-brand hover:underline">privacy policy</Link> or email <Mail to={LEGAL.privacyEmail} />.</p> },
      ]}
    />
  );
}
