import Header from "./header/Header";
import Footer from "./footer/Footer";
import type { ReactNode } from "react";

interface ApiMenuItem {
    id: number;
    title: string;
    url: string;
    slug: string | null;
    parent: string;
    order: number;
    image_id: number | null;
    image: string | null;
}

interface SiteLayoutProps {
    children: ReactNode;
    generalSettings: {
        facebooklink?: string[];
        linkedinlink?: string[];
        [key: string]: any;
    };
    menuItems: ApiMenuItem[];
}

export default function SiteLayout({
    children,
    generalSettings,
    menuItems,
}: SiteLayoutProps) {
    return (
        <>
            <Header
                generalSettings={generalSettings}
                menuItems={menuItems}
            />

            {children}

            <Footer generalSettings={generalSettings} />
        </>
    );
}