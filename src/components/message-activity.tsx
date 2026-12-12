"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

export function RefreshMessages() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  useEffect(() => {
    function refresh() {
      if (!pending && document.visibilityState === "visible") {
        startTransition(() => router.refresh());
      }
    }
    const timer = window.setInterval(refresh, 8000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [router, pending]);
  return null;
}

export function MessageTime({ value }: { value: string }) {
  const [local, setLocal] = useState("");
  useEffect(() => {
    setLocal(new Intl.DateTimeFormat(undefined, {
      month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit",
    }).format(new Date(value)));
  }, [value]);
  return <time dateTime={value}>{local || value.slice(0, 10)}</time>;
}
