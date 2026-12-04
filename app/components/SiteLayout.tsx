import Header from "./header/Header";
import Footer from "./footer/Footer";
import type { ReactNode } from "react";

interface SiteLayoutProps {
    children: ReactNode;
    generalSettings: any;
}

export default function SiteLayout({
    children,
    generalSettings,
}: SiteLayoutProps) {
    return (
        <>
            <Header generalSettings={generalSettings} />
            {children}
            <Footer />
        </>
    );
}