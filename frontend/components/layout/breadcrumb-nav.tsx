"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import { navigationItems } from "@/lib/navigation";

/**
 * Breadcrumb reflecting the current route hierarchy (section > page).
 * Uses font-label at label-sm scale, uppercase, wide tracking.
 */
export function BreadcrumbNav() {
  const pathname = usePathname();
  const segments = pathname.split("/").filter(Boolean);

  const section = navigationItems.find((item) => item.section === segments[0]);
  const page = section?.children?.find((child) => child.href === pathname);

  if (!section) return null;

  return (
    <nav aria-label="Breadcrumb" className="mb-4">
      <ol className="flex items-center gap-1 font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
        <li>
          <Link href={section.href} className="hover:text-primary transition-colors">
            {section.label}
          </Link>
        </li>
        {page && (
          <>
            <li aria-hidden="true" className="select-none">/</li>
            <li className="text-on-surface">{page.label}</li>
          </>
        )}
      </ol>
    </nav>
  );
}
