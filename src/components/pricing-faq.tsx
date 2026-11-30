import { CREDIT_NOTE } from "@/lib/plans";

const FAQ: [string, string][] = [
  ["What is an AI credit?", CREDIT_NOTE],
  ["What happens when I run out?", "Your documents, clients and exports keep working. New AI drafts pause until your credits reset on the 1st of the month or you upgrade."],
  ["Can I pay in my local currency?", "Prices are in US dollars. Local card and bank payments, including naira through Paystack, are coming with online billing."],
  ["Do I need a card for the Free plan?", "No. Sign up, add your business facts and draft your first documents for free."],
  ["Can I change plans later?", "Yes. Move up or down at any time; yearly plans include two months free."],
];

export function PricingFaq() {
  return (
    <section aria-labelledby="faq-h" className="mx-auto w-full max-w-3xl">
      <h2 id="faq-h" className="font-display text-2xl font-extrabold tracking-tight">Questions</h2>
      <div className="mt-4 flex flex-col gap-3">
        {FAQ.map(([q, a]) => (
          <details key={q} className="card group p-5">
            <summary className="cursor-pointer list-none text-[17px] font-semibold marker:hidden">{q}</summary>
            <p className="mt-2 leading-relaxed text-muted">{a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
