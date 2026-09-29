import { headroomApi } from "@/lib/headroom-api";

export const getCheckoutSession = async ({ data }: { data: { sessionId: string } }) => {
  if (typeof data.sessionId !== "string" || !data.sessionId.startsWith("cs_")) {
    throw new Error("invalid session_id");
  }

  const res = await headroomApi.functions.invoke("get-checkout-session", {
    body: { sessionId: data.sessionId },
  });

  if (res.error) {
    throw new Error(res.error.message || "Stripe error");
  }

  return res.data;
};
