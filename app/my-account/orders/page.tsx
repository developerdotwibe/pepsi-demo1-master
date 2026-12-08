import OrdersList from "@/app/components/Account/OrdersList";
import "../my-account.css";
import "../account-area.css";

export const metadata = {
  title: "Orders | Pepsi Home Delivery",
  robots: { index: false, follow: false },
};

export default function OrdersPage() {
  return (
    <main className="my-account-page account-orders-page">
      <div className="container">
        <OrdersList />
      </div>
    </main>
  );
}
