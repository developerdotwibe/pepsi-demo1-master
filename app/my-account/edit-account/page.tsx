import AccountDetailsForm from "@/app/components/Account/AccountDetailsForm";
import "../my-account.css";
import "../account-area.css";

export const metadata = {
  title: "Account details | Pepsi Home Delivery",
  robots: { index: false, follow: false },
};

export default function EditAccountPage() {
  return (
    <main className="my-account-page account-orders-page">
      <div className="container">
        <AccountDetailsForm />
      </div>
    </main>
  );
}
