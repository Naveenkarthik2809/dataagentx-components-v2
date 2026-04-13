"use client";

import { useState } from "react";
import { BreadcrumbNav } from "@/components/layout/breadcrumb-nav";
import { Icon } from "@/components/ui/icon";

export default function SecurityPage() {
  const [oidcIssuer, setOidcIssuer] = useState("https://auth.dataagentx.io/realms/main");
  const [clientId, setClientId] = useState("dataagentx-frontend");
  const [sessionTimeout, setSessionTimeout] = useState(30);
  const [ipAllowlist, setIpAllowlist] = useState("0.0.0.0/0");

  return (
    <div className="p-[var(--content-padding)]">
      <BreadcrumbNav />
      <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface mb-6">
        Security &amp; Secrets
      </h1>

      <div className="max-w-3xl space-y-6">
        {/* OIDC Configuration */}
        <div className="bg-surface-container-lowest shadow-brutalist p-6 space-y-4">
          <h2 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface">
            OIDC Configuration
          </h2>
          <div>
            <label className="block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-1">
              Issuer URL
            </label>
            <input
              value={oidcIssuer}
              onChange={(e) => setOidcIssuer(e.target.value)}
              className="w-full bg-surface-container-low border-b-2 border-outline px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none"
            />
          </div>
          <div>
            <label className="block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-1">
              Client ID
            </label>
            <input
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              className="w-full bg-surface-container-low border-b-2 border-outline px-3 py-2 font-body text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        {/* Session Settings */}
        <div className="bg-surface-container-lowest shadow-brutalist p-6 space-y-4">
          <h2 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface">
            Session Settings
          </h2>
          <div>
            <div className="flex justify-between mb-1">
              <label className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
                Session Timeout (minutes)
              </label>
              <span className="font-mono text-[length:var(--text-label-md)] text-on-surface">{sessionTimeout}</span>
            </div>
            <input
              type="range"
              min={5}
              max={120}
              step={5}
              value={sessionTimeout}
              onChange={(e) => setSessionTimeout(parseInt(e.target.value))}
              className="w-full accent-[var(--color-primary)]"
            />
          </div>
        </div>

        {/* IP Allowlist */}
        <div className="bg-surface-container-lowest shadow-brutalist p-6 space-y-4">
          <h2 className="border-l-4 border-primary pl-3 py-1 font-headline text-[length:var(--text-headline-md)] uppercase text-on-surface">
            IP Allowlist
          </h2>
          <div>
            <label className="block font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant mb-1">
              Allowed CIDRs (one per line)
            </label>
            <textarea
              value={ipAllowlist}
              onChange={(e) => setIpAllowlist(e.target.value)}
              rows={4}
              className="w-full bg-surface-container-low border-b-2 border-outline px-3 py-2 font-mono text-[length:var(--text-body-md)] text-on-surface focus:border-primary focus:outline-none resize-y"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            className="bg-primary text-on-primary px-6 py-2.5 font-label text-[length:var(--text-label-md)] uppercase tracking-widest shadow-brutalist hover:-translate-y-0.5 hover:translate-x-0.5 transition-transform"
          >
            Save Settings
          </button>
        </div>
      </div>
    </div>
  );
}
