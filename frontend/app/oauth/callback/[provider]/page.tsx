"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useParams, useSearchParams, useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";
import { apiClient } from "@/lib/api/client";

/**
 * Dynamic OAuth callback page — handles /oauth/callback/{provider}
 *
 * Flow:
 * 1. GitHub/Snowflake redirects here with ?code=xxx&state=yyy
 * 2. This page sends code+state to the backend
 * 3. Backend exchanges code for tokens and stores them
 * 4. User is redirected back to the integrations page
 */

function OAuthCallbackHandler() {
  const params = useParams<{ provider: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");
  const [message, setMessage] = useState("");
  const exchangedRef = useRef(false);

  useEffect(() => {
    if (exchangedRef.current) return;
    exchangedRef.current = true;

    const code = searchParams.get("code");
    const state = searchParams.get("state");
    const error = searchParams.get("error");
    const errorDescription = searchParams.get("error_description");

    if (error) {
      setStatus("error");
      setMessage(errorDescription || error || "Authorization was denied.");
      return;
    }

    if (!code) {
      setStatus("error");
      setMessage("Missing authorization code from provider.");
      return;
    }

    void exchangeCode(code, state || "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function exchangeCode(code: string, state: string) {
    try {
      const provider = params.provider;
      const res = await apiClient.post(
        `/workspace-services/${provider}/oauth/callback`,
        { code, state }
      );

      if (res.success) {
        setStatus("success");
        setMessage(`${provider.charAt(0).toUpperCase() + provider.slice(1)} connected successfully.`);
        // Redirect to workspace integrations after a brief delay
        setTimeout(() => {
          router.push("/projects");
        }, 1500);
      } else {
        setStatus("error");
        setMessage(res.message || "Failed to complete OAuth exchange.");
      }
    } catch (err) {
      setStatus("error");
      setMessage(err instanceof Error ? err.message : "Failed to complete OAuth exchange.");
    }
  }

  return (
    <div className="relative flex h-screen flex-col items-center justify-center gap-6 bg-surface overflow-hidden">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-48 -right-48 w-[40rem] h-[40rem] rounded-full blur-[80px]" style={{ animation: "floatOrb1 24s ease-in-out infinite", background: "rgba(99,102,241,0.5)" }} />
        <div className="absolute -bottom-32 -left-32 w-[34rem] h-[34rem] rounded-full blur-[80px]" style={{ animation: "floatOrb2 30s ease-in-out infinite", background: "rgba(129,140,248,0.4)" }} />
        <div className="absolute top-[35%] right-[10%] w-[28rem] h-[28rem] rounded-full blur-[80px]" style={{ animation: "floatOrb3 20s ease-in-out infinite", background: "rgba(165,180,252,0.35)" }} />
      </div>
      <div className="relative z-10 flex flex-col items-center gap-6">
      {status === "loading" && (
        <>
          <Icon name="hourglass_empty" size={32} className="text-primary animate-spin" />
          <p className="font-label text-[length:var(--text-label-md)] text-on-surface-variant">
            Connecting {params.provider}...
          </p>
        </>
      )}

      {status === "success" && (
        <>
          <div className="w-16 h-16 bg-[#34c759]/10 flex items-center justify-center rounded-full">
            <Icon name="check_circle" size={32} className="text-[#34c759]" filled />
          </div>
          <p className="font-headline text-[length:var(--text-title-md)] font-bold text-on-surface">
            Connected!
          </p>
          <p className="font-body text-[length:var(--text-body-md)] text-on-surface-variant">
            {message}
          </p>
          <p className="font-body text-[length:var(--text-body-sm)] text-on-surface-variant">
            Redirecting...
          </p>
        </>
      )}

      {status === "error" && (
        <>
          <div className="w-16 h-16 bg-error/10 flex items-center justify-center rounded-full">
            <Icon name="error" size={32} className="text-error" filled />
          </div>
          <p className="font-headline text-[length:var(--text-title-md)] font-bold text-on-surface">
            Connection Failed
          </p>
          <p className="max-w-md text-center font-body text-[length:var(--text-body-md)] text-on-surface-variant">
            {message}
          </p>
          <button
            onClick={() => router.push("/projects")}
            className="mt-4 px-6 py-3 bg-primary text-on-primary font-label text-[length:var(--text-label-md)] font-medium rounded-full"
          >
            Back to Projects
          </button>
        </>
      )}
      </div>
    </div>
  );
}

export default function OAuthCallbackPage() {
  return (
    <Suspense
      fallback={
        <div className="relative flex h-screen items-center justify-center bg-surface overflow-hidden">
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            <div className="absolute -top-48 -right-48 w-[40rem] h-[40rem] rounded-full blur-[80px]" style={{ animation: "floatOrb1 24s ease-in-out infinite", background: "rgba(99,102,241,0.5)" }} />
            <div className="absolute -bottom-32 -left-32 w-[34rem] h-[34rem] rounded-full blur-[80px]" style={{ animation: "floatOrb2 30s ease-in-out infinite", background: "rgba(129,140,248,0.4)" }} />
            <div className="absolute top-[35%] right-[10%] w-[28rem] h-[28rem] rounded-full blur-[80px]" style={{ animation: "floatOrb3 20s ease-in-out infinite", background: "rgba(165,180,252,0.35)" }} />
          </div>
          <div className="relative z-10 flex items-center gap-3">
            <Icon name="hourglass_empty" size={32} className="text-primary animate-spin" />
            <p className="font-label text-[length:var(--text-label-md)] text-on-surface-variant">
              Loading...
            </p>
          </div>
        </div>
      }
    >
      <OAuthCallbackHandler />
    </Suspense>
  );
}
