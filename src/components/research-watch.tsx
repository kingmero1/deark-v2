"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";

/** While research runs, refresh the page when it finishes. */
export function ResearchWatch({ id }: { id: string }) {
  const router = useRouter();
  useEffect(() => {
    const supabase = supabaseBrowser();
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      const { data } = await supabase.from("research_briefs").select("status").eq("id", id).single();
      if (data && (data.status === "done" || data.status === "failed")) { router.refresh(); return; }
      timer = setTimeout(tick, 2500);
    };
    timer = setTimeout(tick, 2500);
    return () => clearTimeout(timer);
  }, [id, router]);
  return null;
}
