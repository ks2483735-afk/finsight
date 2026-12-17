"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Honor the local browser's startup preference while keeping the landing page static. */
export function StartupRoute() {
  const router = useRouter();

  useEffect(() => {
    try {
      if (window.localStorage.getItem("finsight.start-page") === "overview") {
        router.replace("/overview");
      }
    } catch {
      // If browser storage is unavailable, keep the landing page as the default.
    }
  }, [router]);

  return null;
}
