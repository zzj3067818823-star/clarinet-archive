import { normalizeActivationCode } from "@/lib/activation";

export const DEVICE_STORAGE_KEY = "clarinet-archive-device-v1";

const configuredApiUrl = (import.meta.env.VITE_ACTIVATION_API_URL as string | undefined)?.replace(/\/+$/, "") ?? "";
let sessionDeviceId = "";

type ActivationResponse = {
  activated?: boolean;
  message?: string;
  error?: string;
  deviceCount?: number;
  maxDevices?: number;
};

export function getOrCreateDeviceId() {
  try {
    const existing = localStorage.getItem(DEVICE_STORAGE_KEY);
    if (existing) return existing;
    const deviceId = globalThis.crypto.randomUUID();
    localStorage.setItem(DEVICE_STORAGE_KEY, deviceId);
    return deviceId;
  } catch {
    if (!sessionDeviceId) sessionDeviceId = globalThis.crypto.randomUUID();
    return sessionDeviceId;
  }
}

export async function requestServerActivation(
  code: string,
  deviceId: string,
  apiBaseUrl: string,
  fetcher: typeof fetch = fetch,
) {
  let response: Response;
  try {
    response = await fetcher(`${apiBaseUrl.replace(/\/+$/, "")}/api/activation/activate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, deviceId }),
    });
  } catch {
    throw new Error("暂时无法连接激活服务，请检查网络后重试。已激活的设备仍可继续使用。");
  }

  let result: ActivationResponse = {};
  try { result = await response.json() as ActivationResponse; }
  catch { throw new Error("激活服务返回异常，请稍后重试。"); }

  if (response.status === 401) return false;
  if (!response.ok) throw new Error(result.message || "激活失败，请稍后重试。");
  return result.activated === true;
}

export function activateWithServer(code: string) {
  if (!configuredApiUrl) throw new Error("激活服务暂时不可用，请联系网站管理者。");
  const normalized = normalizeActivationCode(code);
  if (normalized.length !== 16) return Promise.resolve(false);
  return requestServerActivation(code, getOrCreateDeviceId(), configuredApiUrl);
}
