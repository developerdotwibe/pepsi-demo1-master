"use client";

import { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useCart } from "@/app/context/CartContext";
import AccountNavigation from "./AccountNavigation";

// Navigation + content frame for the My Account sub-pages (orders, order
// details). Logging out repeats what the My Account page does: call the
// WordPress /logout endpoint, clear the stored tokens, then return to the
// login screen.
export default function AccountLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { refreshCartCount } = useCart();

  const handleLogout = async () => {
    const token = localStorage.getItem("auth_token");

    try {
      if (token) {
        await fetch(`${process.env.NEXT_PUBLIC_WORDPRESS_API_URL}/logout`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
        });
      }
    } catch (error) {
      console.error("Logout error:", error);
    } finally {
      localStorage.removeItem("auth_token");
      localStorage.removeItem("woocommerce_cart_token");
      refreshCartCount();
      router.push("/my-account");
    }
  };

  return (
    <div className="account-dashboard">
      <AccountNavigation onLogout={handleLogout} />
      <div className="account-dashboard-content">{children}</div>
    </div>
  );
}
