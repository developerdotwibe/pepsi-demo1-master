import { NextRequest, NextResponse } from "next/server";
import {
  errorResponse,
  getVerifiedCustomerId,
  toAccountOrder,
  VISIBLE_STATUSES,
  wooGet,
} from "@/app/lib/wc-account";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

// GET /api/account/orders?page=1&per_page=10
// Lists only the logged-in customer's orders. The customer id is taken from the
// verified /profile response; a customer id sent by the browser is ignored.
export async function GET(request: NextRequest) {
  try {
    const customerId = await getVerifiedCustomerId(
      request.headers.get("Authorization")
    );

    const page = Math.min(
      Math.max(parseInt(request.nextUrl.searchParams.get("page") || "1", 10) || 1, 1),
      1000
    );
    const perPage = Math.min(
      Math.max(parseInt(request.nextUrl.searchParams.get("per_page") || "10", 10) || 10, 1),
      50
    );

    const params = new URLSearchParams({
      customer: String(customerId),
      page: String(page),
      per_page: String(perPage),
      orderby: "date",
      order: "desc",
    });
    VISIBLE_STATUSES.forEach((status) => params.append("status[]", status));

    const { data, headers } = await wooGet("/orders", params);

    const orders = (Array.isArray(data) ? data : [])
      // Defence in depth: never return an order that is not this customer's.
      .filter((order) => Number(order?.customer_id) === customerId)
      .map(toAccountOrder);

    const total = Number(headers.get("x-wp-total")) || orders.length;
    const totalPages = Number(headers.get("x-wp-totalpages")) || (total ? 1 : 0);

    return NextResponse.json(
      { orders, page, per_page: perPage, total, total_pages: totalPages },
      { headers: NO_STORE }
    );
  } catch (error) {
    return errorResponse(error);
  }
}
