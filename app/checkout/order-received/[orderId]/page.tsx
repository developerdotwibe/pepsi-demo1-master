import { Suspense } from "react";
import Header from "@/app/components/header/Header";
import Footer from "@/app/components/footer/Footer";
import OrderReceived from "@/app/components/OrderReceived/OrderReceived";
import "./order-received.css";

interface OrderReceivedPageProps {
  params: Promise<{ orderId: string }>;
}

export const metadata = {
  title: "Order received | Pepsi Home Delivery",
  robots: { index: false, follow: false },
};

export default async function OrderReceivedPage({ params }: OrderReceivedPageProps) {
  const { orderId } = await params;

  return (
    <>
      <Header />

      <main className="order-received-page">
        <div className="container">
          <Suspense fallback={<div className="order-received-status">Loading your order...</div>}>
            <OrderReceived orderId={orderId} />
          </Suspense>
        </div>
      </main>

      <Footer />
    </>
  );
}
