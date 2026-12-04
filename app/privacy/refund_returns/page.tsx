import RefundReturns from "@/app/components/RefundReturns/RefundReturns";

interface RefundReturnsApiData {
  title?: string;
  content?: string;
}

export default async function RefundReturnsPage() {
  let refundContent: RefundReturnsApiData = {
    title: "Refund and Returns Policy",
    content: "",
  };

  try {
    const response = await fetch(
      `${process.env.NEXT_PUBLIC_WORDPRESS_API_URL}/page/refund_returns`,
      { cache: "no-store" }
    );

    if (!response.ok) {
      throw new Error(`API failed: ${response.status}`);
    }

    const data: RefundReturnsApiData = await response.json();

    refundContent = {
      title: data.title || "Refund and Returns Policy",
      content: data.content || "",
    };
  } catch (error) {
    console.error("Refund and Returns API error:", error);
  }

  return (
    <RefundReturns
      title={refundContent.title || "Refund and Returns Policy"}
      content={refundContent.content || ""}
    />
  );
}