import { describe, expect, it, vi } from "vitest";
import { getOrCreateDeviceId, requestServerActivation } from "./activationApi";

const deviceId = "550e8400-e29b-41d4-a716-446655440000";

function response(status: number, body: object) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

describe("server activation", () => {
  it("accepts a successful activation and reports device information", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(response(200, { activated: true, deviceCount: 1, maxDevices: 2 }));
    await expect(requestServerActivation("TEST-CODE-123456", deviceId, "https://api.example.com/", fetcher)).resolves.toEqual({
      deviceName: expect.any(String),
      deviceCount: 1,
      maxDevices: 2,
    });
    expect(fetcher).toHaveBeenCalledWith("https://api.example.com/api/activation/activate", expect.objectContaining({ method: "POST" }));
    const [, options] = fetcher.mock.calls[0];
    expect(JSON.parse(String(options?.body))).toMatchObject({
      code: "TEST-CODE-123456",
      deviceId,
      deviceLabel: expect.any(String),
    });
  });

  it("returns null for an invalid code", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(response(401, { activated: false, error: "INVALID_CODE" }));
    await expect(requestServerActivation("WRONG-CODE-1234", deviceId, "https://api.example.com", fetcher)).resolves.toBeNull();
  });

  it("shows the server's third-device error", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(response(409, { activated: false, error: "DEVICE_LIMIT", message: "这个激活码已在两台设备上激活，无法激活第三台设备。" }));
    await expect(requestServerActivation("TEST-CODE-123456", deviceId, "https://api.example.com", fetcher)).rejects.toThrow("第三台设备");
  });

  it("explains a network failure without clearing existing access", async () => {
    const fetcher = vi.fn<typeof fetch>().mockRejectedValue(new TypeError("offline"));
    await expect(requestServerActivation("TEST-CODE-123456", deviceId, "https://api.example.com", fetcher)).rejects.toThrow("已激活的设备仍可继续使用");
  });

  it("reuses the stored device ID", () => {
    const values = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    });
    const first = getOrCreateDeviceId();
    values.set("clarinet-archive-device-v1", deviceId);
    expect(getOrCreateDeviceId()).toBe(deviceId);
    expect(first).toMatch(/^[0-9a-f-]{36}$/);
    vi.unstubAllGlobals();
  });
});
