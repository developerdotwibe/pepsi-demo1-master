"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

interface AccountNavigationProps {
  onLogout: () => void;
}

const accountLinks = [
  { label: "Dashboard", href: "/my-account" },
  { label: "Orders", href: "/my-account/orders" },
  { label: "Addresses", href: "/my-account/edit-address" },
  { label: "Account details", href: "/my-account/edit-account" },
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
          {link.label}
        </Link>
      ))}

      <button
        type="button"
        className="account-nav-link"
        onClick={onLogout}
      >
        Log out
      </button>
    </nav>
  );
}