import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import PepsiFont from "next/font/local";
import HelveticaFont from "next/font/local";
import { CartProvider } from "./context/CartContext";
import GlobalContactPopup from "./components/GlobalContactPopup/GlobalContactPopup";
import FloatingCart from "./components/FloatingCart";
import HomeLoader from "./components/HomeLoader";
import SiteLayout from "./components/SiteLayout";
import Script from "next/script";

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

const indexingEnabled =
    process.env.ROBOTS_INDEXING_ENABLED === "true";

export const metadata: Metadata = {
    title: "Pepsi Home Delivery",
    description: "Delivering Pepsi products to your doorstep",

    robots: {
        index: indexingEnabled,
        follow: indexingEnabled,
        googleBot: {
            index: indexingEnabled,
            follow: indexingEnabled,
            noimageindex: !indexingEnabled,
        },
    },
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
        <html lang="en" data-scroll-behavior="smooth" className={`${geistSans.variable} ${geistMono.variable} ${pepsifont.variable} ${helveticafont.variable} h-full antialiased`}>
            <head>
                {/* Google Tag Manager */}
                <Script
                    id="google-tag-manager"
                    strategy="beforeInteractive"
                    dangerouslySetInnerHTML={{
                        __html: `
                            (function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
                            new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
                            j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
                            'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
                            })(window,document,'script','dataLayer','GTM-NX5F8M6');
                        `,
                    }}
                />

                {/* Google Analytics 4 */}
                <Script
                    src="https://www.googletagmanager.com/gtag/js?id=G-31DJVE8V33"
                    strategy="afterInteractive"
                />

                <Script
                    id="google-analytics"
                    strategy="afterInteractive"
                    dangerouslySetInnerHTML={{
                        __html: `
                            window.dataLayer = window.dataLayer || [];
                            function gtag(){window.dataLayer.push(arguments);}

                            // Default consent state
                            gtag('consent', 'default', {
                                analytics_storage: 'denied',
                                ad_storage: 'denied',
                                ad_user_data: 'denied',
                                ad_personalization: 'denied',
                                wait_for_update: 500
                            });

                            gtag('js', new Date());
                            gtag('set', 'developer_id.dOGY3NW', true);

                            gtag('config', 'G-31DJVE8V33', {
                                allow_google_signals: true,
                                send_page_view: true,
                                custom_map: {
                                    dimension1: 'logged_in'
                                }
                            });
                        `,
                    }}
                />

                {/* Google Site Verification */}
                <meta
                    name="google-site-verification"
                    content="rRQ9la9R3VWXJiFVkm1VS4bcdumoAcTALhOXnXXlRr8"
                />
            </head>
            <body className="min-h-full flex flex-col">
                {/* Google Tag Manager (noscript) */}
                <noscript>
                    <iframe
                        src="https://www.googletagmanager.com/ns.html?id=GTM-NX5F8M6"
                        height="0"
                        width="0"
                        style={{ display: "none", visibility: "hidden" }}
                        title="Google Tag Manager"
                    />
                </noscript>

                {/* Before the header, so a direct homepage visit paints it first */}
                <HomeLoader />

                <CartProvider>
                    <SiteLayout generalSettings={generalSettings} menuItems={menuItems}>
                        {children}
                    </SiteLayout>

                    <GlobalContactPopup />
                    <FloatingCart />
                </CartProvider>
            </body>
        </html>
    );
}