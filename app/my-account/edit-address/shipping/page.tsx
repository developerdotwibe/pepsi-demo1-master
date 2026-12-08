import AddressForm from "@/app/components/Account/AddressForm";
import "../../my-account.css";
import "../../account-area.css";

export const metadata = {
  title: "Edit shipping address | Pepsi Home Delivery",
  robots: { index: false, follow: false },
};

export default function EditShippingAddressPage() {
  return (
    <main className="my-account-page account-orders-page">
      <div className="container">
        <AddressForm kind="shipping" />
      </div>
    </main>
  );
}
