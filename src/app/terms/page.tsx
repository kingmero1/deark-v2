import Link from "next/link";
import { LegalPage, Mail } from "@/components/legal-page";
import { LEGAL } from "@/lib/legal";

export const metadata = { title: "Terms of service", description: "The terms for using DEARK AI." };

const ul = "list-disc space-y-1.5 pl-6";

export default function TermsPage() {
  return (
    <LegalPage
      current="/terms"
      title="Terms of service"
      intro={<p>These terms are the agreement between you and {LEGAL.entity} (&ldquo;DEARK AI&rdquo;, &ldquo;we&rdquo;) for using DEARK AI at deark.ai and app.deark.ai and in our mobile apps. By creating an account you accept them. If you use DEARK AI for a company, you confirm you may accept them for that company.</p>}
      sections={[
        { id: "service", heading: "The service", body: <>
          <p>DEARK AI helps businesses prepare proposals, quotations, invoices, tenders, business plans, financial projections and research, using the business facts and files you provide. Noah, the assistant in the app, can plan and start these tasks for you.</p>
          <p>We improve the service often. We may add, change or remove features; if a change takes away something you pay for, we will tell you in advance.</p>
        </> },
        { id: "account", heading: "Your account", body: <ul className={ul}>
          <li>Give accurate details and keep your password private. You are responsible for activity in your account.</li>
          <li>You must be at least 18 and able to enter a contract.</li>
          <li>Workspace owners control who is invited and what plan the workspace is on.</li>
        </ul> },
        { id: "plans", heading: "Plans, trial and payment", body: <>
          <ul className={ul}>
            <li>Plans, prices and credit allowances are listed on the <Link href="/pricing" className="text-brand hover:underline">pricing page</Link>. Prices are in US dollars and exclude any taxes your country charges.</li>
            <li>Each person&apos;s first workspace gets a free 7-day trial without a card. If you add a card during the trial, it extends to 30 days from sign-up and your chosen plan starts automatically when it ends unless you cancel first. To check the card we charge a small amount and refund it at once. We email you a reminder 3 days before the first charge.</li>
            <li>Paid plans renew automatically each month or year until cancelled. Payments are processed by Paystack; we never see or store your full card number.</li>
            <li>Credits reset at the start of each billing period and do not roll over. Unused credits have no cash value.</li>
            <li>Cancellation and refunds are covered in our <Link href="/cancellation" className="text-brand hover:underline">cancellation and refund policy</Link>.</li>
          </ul>
        </> },
        { id: "content", heading: "Your content", body: <>
          <p>You own the facts, files and documents you put into DEARK AI and the documents it produces for you. You give us permission to store and process them only to run the service for you.</p>
          <p>You confirm you have the right to upload what you upload, and that it doesn&apos;t break anyone else&apos;s rights or any confidentiality you owe.</p>
        </> },
        { id: "review", heading: "Check before you send", body: <>
          <p>DEARK AI drafts from your confirmed facts and flags anything missing or unverified, but drafts, calculations and research can still contain mistakes. You are responsible for reviewing every document, figure and price before you send, sign or rely on it. DEARK AI does not give legal, tax, financial or engineering advice.</p>
        </> },
        { id: "use", heading: "Acceptable use", body: <ul className={ul}>
          <li>Don&apos;t use DEARK AI to deceive clients, forge records, invent qualifications or experience, or break procurement rules.</li>
          <li>Don&apos;t try to break, overload, reverse-engineer or get around the limits of the service, or access other people&apos;s data.</li>
          <li>Don&apos;t upload malware or content that is illegal where you or your client operate.</li>
        </ul> },
        { id: "suspension", heading: "Suspension and closing accounts", body: <>
          <p>We may suspend an account that breaks these terms or puts other users or the service at risk, and we will tell you why unless the law prevents it. You can close your account at any time from Settings or by emailing <Mail to={LEGAL.supportEmail} />. After closing, we delete your workspace data as described in the <Link href="/privacy" className="text-brand hover:underline">privacy policy</Link>.</p>
        </> },
        { id: "liability", heading: "Liability", body: <>
          <p>We provide the service with reasonable skill and care, but we can&apos;t promise it will be uninterrupted or error-free. To the extent the law allows, we are not liable for lost profits, lost contracts or indirect losses, and our total liability in any 12 months is limited to what you paid us in that period. Nothing here limits liability that cannot be limited by law.</p>
        </> },
        { id: "law", heading: "Changes and governing law", body: <>
          <p>If we change these terms in a way that matters, we will email workspace owners at least 14 days before the change applies. These terms are governed by the laws of {LEGAL.country}.</p>
          <p>Questions: <Mail to={LEGAL.supportEmail} />.</p>
        </> },
      ]}
    />
  );
}
