"use client";

import { useTheme } from "next-themes";
import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import { useAuth } from "@/components/providers/auth-provider";

interface ProfileItem {
  icon: string;
  label: string;
  action: React.ReactNode;
}

export default function ProfilePage() {
  const { theme, setTheme } = useTheme();
  const { logout } = useAuth();

  const isDark = theme === "dark";

  const items: ProfileItem[] = [
    {
      icon: "dark_mode",
      label: "Theme Switch",
      action: (
        <button
          type="button"
          role="switch"
          aria-checked={isDark}
          onClick={() => setTheme(isDark ? "light" : "dark")}
          className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
            isDark ? "bg-primary" : "bg-outline-variant"
          }`}
        >
          <span
            className={`inline-block h-4 w-4 rounded-full bg-on-primary transition-transform ${
              isDark ? "translate-x-6" : "translate-x-1"
            }`}
          />
        </button>
      ),
    },
    {
      icon: "notifications",
      label: "Notifications",
      action: (
        <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
          Coming soon
        </span>
      ),
    },
    {
      icon: "help",
      label: "Help",
      action: (
        <span className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-on-surface-variant">
          Coming soon
        </span>
      ),
    },
    {
      icon: "manage_accounts",
      label: "Profile Settings",
      action: (
        <Link
          href="/admin/users"
          className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-primary hover:text-on-surface transition-colors flex items-center gap-1"
        >
          Manage
          <Icon name="arrow_forward" size={14} />
        </Link>
      ),
    },
    {
      icon: "logout",
      label: "Logout",
      action: (
        <button
          type="button"
          onClick={logout}
          className="font-label text-[length:var(--text-label-sm)] uppercase tracking-widest text-error hover:text-on-surface transition-colors"
        >
          Sign out
        </button>
      ),
    },
  ];

  return (
    <div className="p-[var(--content-padding)]">
      {/* Header */}
      <div className="mb-8">
        <h1 className="font-headline text-[length:var(--text-display-lg)] text-on-surface leading-tight">
          Profile
        </h1>
        <p className="font-body text-[length:var(--text-body-md)] text-on-surface-variant mt-1">
          Manage your preferences and account settings
        </p>
      </div>

      {/* Profile items list */}
      <div className="bg-surface-container-lowest border border-outline-variant shadow-[var(--shadow-brutalist-soft)] max-w-2xl">
        <ul role="list">
          {items.map((item, idx) => (
            <li
              key={item.label}
              className={`flex items-center justify-between px-6 py-4 ${
                idx < items.length - 1
                  ? "border-b border-outline-variant"
                  : ""
              }`}
            >
              <div className="flex items-center gap-4">
                <span className="flex items-center justify-center w-8 h-8 bg-surface-container-high text-primary">
                  <Icon name={item.icon} size={20} />
                </span>
                <span className="font-body text-[length:var(--text-body-md)] text-on-surface">
                  {item.label}
                </span>
              </div>
              {item.action}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
