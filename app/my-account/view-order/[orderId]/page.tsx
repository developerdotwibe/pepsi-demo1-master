import OrderDetails from "@/app/components/Account/OrderDetails";
import "../../my-account.css";
import "../../account-area.css";

export const metadata = {
  title: "Order details | Pepsi Home Delivery",
  robots: { index: false, follow: false },
};

export default async function ViewOrderPage({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  const { orderId } = await params;

  return (
    <main className="my-account-page account-orders-page">
      <div className="container">
        <OrderDetails orderId={orderId} />
      </div>
    </main>
  );
}
