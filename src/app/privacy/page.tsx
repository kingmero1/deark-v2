import { LegalPage, Mail } from "@/components/legal-page";
import { LEGAL } from "@/lib/legal";

export const metadata = { title: "Privacy policy", description: "How DEARK AI collects, uses and protects your information." };

const ul = "list-disc space-y-1.5 pl-6";

export default function PrivacyPage() {
  return (
    <LegalPage
      current="/privacy"
      title="Privacy policy"
      intro={<p>This policy explains what information DEARK AI collects, why, who we share it with and the choices you have. {LEGAL.entity} is responsible for your information. We follow the Nigeria Data Protection Act 2023 and, for users in the UK and EU, the GDPR.</p>}
      sections={[
        { id: "collect", heading: "What we collect", body: <ul className={ul}>
          <li><strong>Account details:</strong> your name, email address and password (stored only as a secure hash).</li>
          <li><strong>Business information:</strong> your company profile, business facts, logo, price lists, clients and the files you upload.</li>
          <li><strong>Documents and research:</strong> drafts, quotations, tenders, plans and research briefs you create, and voice recordings you send to Noah (turned into text, then discarded).</li>
          <li><strong>Billing:</strong> your plan, payment status and the last four digits and expiry of your card, from Paystack. We never receive your full card number.</li>
          <li><strong>Usage:</strong> sign-in times, credits used, device and browser type, and error reports that help us fix problems.</li>
        </ul> },
        { id: "use", heading: "How we use it", body: <><ul className={ul}>
          <li>To run DEARK AI for you: drafting, research, exports, client links and Noah&apos;s tasks.</li>
          <li>To bill you, send service emails (sign-up, trial reminders, receipts) and give support.</li>
          <li>To keep the service secure and working, and to understand which features are used.</li>
        </ul>
        <p>We do not sell your information, and we do not use your business data or documents to train AI models.</p></> },
        { id: "share", heading: "Who we share it with", body: <>
          <p>We use trusted providers who process information for us under contract, and only for running DEARK AI:</p>
          <ul className={ul}>
            <li>Supabase (database, file storage and sign-in) and Railway (hosting)</li>
            <li>OpenAI (drafting, research and speech-to-text, through its business API, which does not train on our data)</li>
            <li>Resend (email), Paystack (payments) and Sentry (error reports)</li>
          </ul>
          <p>Some of these providers store data outside Nigeria, including in the EU and the US. We rely on their contractual safeguards for these transfers. We may also share information when the law requires it.</p>
        </> },
        { id: "clients", heading: "Your clients' information", body: <p>When you add clients or upload their requests, you decide what goes in. You are responsible for having a lawful reason to share it with us; we process it only on your instructions to prepare your documents.</p> },
        { id: "keep", heading: "How long we keep it", body: <p>We keep your information while your account is open. When you close your account we delete your workspace data within 30 days, and remove it from backups within a further 30 days. We keep billing records for as long as tax law requires.</p> },
        { id: "rights", heading: "Your rights", body: <>
          <p>You can ask to see, correct, download or delete your information, object to how we use it, or withdraw consent you gave. Most of this you can do yourself in the app. For anything else email <Mail to={LEGAL.privacyEmail} /> and we will answer within 30 days.</p>
          <p>If you&apos;re not satisfied, you can complain to the Nigeria Data Protection Commission, or your local data protection authority.</p>
        </> },
        { id: "security", heading: "Security", body: <p>Data is encrypted in transit and at rest. Each workspace&apos;s data is walled off from every other workspace at the database level, and staff access is limited to what is needed to support you.</p> },
        { id: "cookies", heading: "Cookies", body: <p>We use only the cookies needed to keep you signed in and secure. We don&apos;t use advertising cookies.</p> },
        { id: "changes", heading: "Changes and contact", body: <p>We will post changes here and email account owners about important ones. Questions about privacy: <Mail to={LEGAL.privacyEmail} />.</p> },
      ]}
    />
  );
}
