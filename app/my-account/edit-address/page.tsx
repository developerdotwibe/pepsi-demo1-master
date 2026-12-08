import AddressesView from "@/app/components/Account/AddressesView";
import "../my-account.css";
import "../account-area.css";

export const metadata = {
  title: "Addresses | Pepsi Home Delivery",
  robots: { index: false, follow: false },
};

export default function AddressesPage() {
  return (
    <main className="my-account-page account-orders-page">
      <div className="container">
        <AddressesView />
      </div>
    </main>
  );
}
