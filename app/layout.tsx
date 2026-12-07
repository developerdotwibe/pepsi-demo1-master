import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import PepsiFont from "next/font/local";
import HelveticaFont from "next/font/local";
import { CartProvider } from "./context/CartContext";
import GlobalContactPopup from "./components/GlobalContactPopup/GlobalContactPopup";
import FloatingCart from "./components/FloatingCart";
import SiteLayout from "./components/SiteLayout";

const pepsifont = PepsiFont({
    src: [
        {
            path: "../public/fonts/Pepsi-regular.woff",
            weight: "400",
            style: "normal",
        },
        {
            path: "../public/fonts/Pepsi-shrink.woff",
            weight: "700",
            style: "normal",
        },
        {
            path: "../public/fonts/Pepsi-wide.woff",
            weight: "700",
            style: "normal",
        },
    ],
    variable: "--font-pepsi",
});

const helveticafont = HelveticaFont({
    src: [
        {
            path: "../public/fonts/HelveticaNeueRegular.woff",
            weight: "400",
            style: "normal",
        },
        {
            path: "../public/fonts/HelveticaNeueMedium.woff",
            weight: "600",
            style: "normal",
        },
        {
            path: "../public/fonts/HelveticaNeueBold.woff",
            weight: "800",
            style: "normal",
        },
    ],
    variable: "--font-helvetica",
});

const geistSans = Geist({
    variable: "--font-geist-sans",
    subsets: ["latin"],
});

const geistMono = Geist_Mono({
    variable: "--font-geist-mono",
    subsets: ["latin"],
});

export const metadata: Metadata = {
    title: "Pepsi Home Delivery",
    description: "Delivering Pepsi products to your doorstep",
};

async function getGeneralSettings() {
    try {
        const response = await fetch(
            `${process.env.NEXT_PUBLIC_WORDPRESS_API_URL}/page/general-settings`,
            { cache: "no-store" }
        );

        if (!response.ok) {
            throw new Error("Failed to fetch general settings");
        }

        const data = await response.json();

        return data?.["wck-meta"] || {};
    } catch (error) {
        console.error("General settings API error:", error);
        return {};
    }
}

async function getHeaderMenu() {
    try {
        const response = await fetch(
            `${process.env.NEXT_PUBLIC_WORDPRESS_API_URL}/menu/top`,
            { cache: "no-store" }
        );

        if (!response.ok) {
            throw new Error("Failed to fetch header menu");
        }

        return await response.json();
    } catch (error) {
        console.error("Header menu API error:", error);
        return [];
    }
}

export const dynamic = "force-dynamic";

export default async function RootLayout({
    children,
}: Readonly<{ children: React.ReactNode }>) {
    const [generalSettings, menuItems] = await Promise.all([ getGeneralSettings(), getHeaderMenu(), ]);

    return (
        <html
            lang="en"
            className={`${geistSans.variable} ${geistMono.variable} ${pepsifont.variable} ${helveticafont.variable} h-full antialiased`}
        >
            <body className="min-h-full flex flex-col">
                <CartProvider>
                    <SiteLayout generalSettings={generalSettings} menuItems={menuItems} >
                        {children}
                    </SiteLayout>

                    <GlobalContactPopup />
                    <FloatingCart />
                </CartProvider>
            </body>
        </html>
    );
}