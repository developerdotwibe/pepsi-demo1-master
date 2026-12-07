import LostPassword from "@/app/components/LostPassword/LostPassword";
import ResetPassword from "@/app/components/ResetPassword/ResetPassword";

interface Props {
  searchParams: Promise<{
    "reset-token"?: string;
    login?: string;
  }>;
}

export default async function LostPasswordPage({ searchParams }: Props) {
  const params = await searchParams;

  const resetToken = params["reset-token"] || "";
  const login = params.login || "";

  if (resetToken && login) {
    return (
      <ResetPassword
        resetKey={resetToken}
        login={login}
      />
    );
  }

  return <LostPassword />;
}