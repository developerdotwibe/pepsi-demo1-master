// import Header from "@/app/components/header/Header";
// import Footer from "@/app/components/footer/Footer";
import LoginForm from "@/app/components/Account/LoginForm";
import "./my-account.css";
import "./account-area.css";
import "./account-area.css";

export default function MyAccount() {
  return (
    <>

      <main className="my-account-page">
        <div className="container">
          <LoginForm />
        </div>
      </main>

    </>
  );
}