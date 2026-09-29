import { headroomApi } from "@/lib/headroom-api";

type ShareClickInput = { platform: string; archetype_name: string; completed: boolean };

export const logShareClick = async ({ data }: { data: ShareClickInput }) => {
  if (!data.platform || !data.archetype_name) {
    throw new Error("Missing required fields");
  }

  const res = await headroomApi.functions.invoke("log-share-click", {
    body: data,
  });

  if (res.error) {
    console.error("log-share-click insert error", res.error);
    return { success: false };
  }

  return res.data || { success: true };
};
