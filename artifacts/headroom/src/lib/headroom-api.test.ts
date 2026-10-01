import { afterEach, describe, expect, it, vi } from "vitest";
import { headroomApi } from "./headroom-api";

afterEach(() => vi.unstubAllGlobals());

describe("intervention status updates", () => {
  it.each(["done", "dismissed", "snoozed"])("sends %s to the intervention route using POST", async (status) => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: true }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await headroomApi.from("interventions").update({ status }).eq("id", "action-123");

    expect(result.error).toBeNull();
    expect(fetchMock).toHaveBeenCalledWith("/api/headroom/interventions/action-123", expect.objectContaining({
      method: "POST",
      credentials: "include",
      body: expect.stringContaining(`"status":"${status}"`),
    }));
  });
});