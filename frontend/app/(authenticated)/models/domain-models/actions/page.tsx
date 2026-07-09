"use client";

import { useSearchParams, redirect } from "next/navigation";

export default function ActionsRedirect() {
  const searchParams = useSearchParams();
  const mode = searchParams.get("mode");
  if (mode === "new" || mode === "edit") {
    redirect(`/models/domain-models/events-actions?mode=${mode}`);
  }
  redirect("/models/domain-models/events-actions");
}
