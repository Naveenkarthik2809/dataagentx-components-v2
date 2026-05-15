"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function NewConnectionRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/data/connections");
  }, [router]);
  return null;
}
