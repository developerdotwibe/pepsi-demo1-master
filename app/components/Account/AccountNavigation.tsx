"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

interface AccountNavigationProps {
  onLogout: () => void;
}

const iconProps = {
  width: 18,
  height: 18,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.75,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true as const,
};

const accountLinks = [
  {
    label: "Dashboard",
    href: "/my-account",
    icon: (
      <svg {...iconProps}>
        <rect x="3" y="3" width="7" height="7" rx="1" />
        <rect x="14" y="3" width="7" height="7" rx="1" />
        <rect x="14" y="14" width="7" height="7" rx="1" />
        <rect x="3" y="14" width="7" height="7" rx="1" />
      </svg>
    ),
  },
  {
    label: "Orders",
    href: "/my-account/orders",
    icon: (
      <svg {...iconProps}>
        <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
        <path d="M3 6h18" />
        <path d="M16 10a4 4 0 0 1-8 0" />
      </svg>
    ),
  },
  {
    label: "Addresses",
    href: "/my-account/edit-address",
    icon: (
      <svg {...iconProps}>
        <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
        <circle cx="12" cy="10" r="3" />
      </svg>
    ),
  },
  {
    label: "Account details",
    href: "/my-account/edit-account",
    icon: (
      <svg {...iconProps}>
        <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
        <circle cx="12" cy="7" r="4" />
      </svg>
    ),
  },
];

export default function AccountNavigation({
  onLogout,
}: AccountNavigationProps) {
  const pathname = usePathname();

  return (
    <nav className="account-navigation">
      {accountLinks.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          className={`account-nav-link ${
            pathname === link.href ||
            (link.href === "/my-account/orders" &&
              pathname.startsWith("/my-account/view-order"))
              ? "active"
              : ""
          }`}
        >
          {link.icon}
          <span>{link.label}</span>
        </Link>
      ))}

      <button
        type="button"
        className="account-nav-link"
        onClick={onLogout}
      >
        <svg {...iconProps}>
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
          <polyline points="16 17 21 12 16 7" />
          <line x1="21" y1="12" x2="9" y2="12" />
        </svg>
        <span>Log out</span>
      </button>
    </nav>
  );
}