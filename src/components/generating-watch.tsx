"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";

/** While a document is being drafted, refresh the page as sections arrive. */
export function GeneratingWatch({ docId }: { docId: string }) {
  const router = useRouter();
  useEffect(() => {
    const supabase = supabaseBrowser();
    let last = -1, timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      const { data } = await supabase.from("documents").select("status, content").eq("id", docId).single();
      const n = (data?.content as { sections?: unknown[] })?.sections?.length ?? 0;
      if (n !== last || data?.status !== "generating") { last = n; router.refresh(); }
      if (data?.status === "generating") timer = setTimeout(tick, 2000);
    };
    timer = setTimeout(tick, 1500);
    return () => clearTimeout(timer);
  }, [docId, router]);
  return null;
}
