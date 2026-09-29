import { headroomApi } from "@/lib/headroom-api";

export const verifyCorporateDomain = async ({ data }: { data: { email: string } }) => {
  if (typeof data.email !== "string") throw new Error("Invalid email");
  const trimmed = data.email.trim().toLowerCase();
  if (trimmed.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    throw new Error("Invalid email");
  }

  const res = await headroomApi.functions.invoke("verify-corporate-domain", {
    body: { email: trimmed },
  });

  if (res.error) {
    console.error("verify-corporate-domain error", res.error);
    // If the edge function is missing, we gracefully return false
    return { allowed: false };
  }

  return res.data || { allowed: false };
};
