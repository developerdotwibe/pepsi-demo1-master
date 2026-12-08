import { NextRequest, NextResponse } from "next/server";
import {
  AccountApiError,
  errorResponse,
  getVerifiedCustomerId,
  toAccountOrder,
  wooGet,
} from "@/app/lib/wc-account";

export const dynamic = "force-dynamic";

// GET /api/account/orders/:orderId
// Returns one order only if it belongs to the verified customer. Another
// customer's order (or a missing one) is answered with the same 404, so order
// ids cannot be probed.
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ orderId: string }> }
) {
  try {
    const customerId = await getVerifiedCustomerId(
      request.headers.get("Authorization")
    );

    const { orderId } = await context.params;
    if (!/^\d{1,12}$/.test(orderId)) {
      throw new AccountApiError(400, "invalid_order_id", "Invalid order number.");
    }

    const { data } = await wooGet(`/orders/${orderId}`);
    const order = data as { customer_id?: number; status?: string };

    if (
      Number(order?.customer_id) !== customerId ||
      ["trash", "checkout-draft", "auto-draft"].includes(order?.status || "")
    ) {
      throw new AccountApiError(404, "order_not_found", "Order not found.");
    }

    return NextResponse.json(toAccountOrder(order), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
