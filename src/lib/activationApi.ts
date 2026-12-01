import { normalizeActivationCode } from "@/lib/activation";

export const DEVICE_STORAGE_KEY = "clarinet-archive-device-v1";
export const DEVICE_INFO_STORAGE_KEY = "clarinet-archive-device-info-v1";

const configuredApiUrl = (import.meta.env.VITE_ACTIVATION_API_URL as string | undefined)?.replace(/\/+$/, "") ?? "";
let sessionDeviceId = "";

export type ActivationDeviceInfo = {
  deviceName: string;
  deviceCount: number;
  maxDevices: number;
};

type ActivationResponse = {
  activated?: boolean;
  message?: string;
  error?: string;
  deviceCount?: number;
  maxDevices?: number;
  deviceName?: string;
  deviceLabel?: string;
};

export function getDeviceName() {
  const agent = navigator.userAgent;
  if (/iPhone/i.test(agent)) return "iPhone";
  if (/iPad/i.test(agent) || (/Macintosh/i.test(agent) && /Mobile/i.test(agent))) return "iPad";
  if (/Android/i.test(agent)) return /Mobile/i.test(agent) ? "Android 手机" : "Android 平板";
  if (/Windows/i.test(agent)) return "Windows 电脑";
  if (/Macintosh|Mac OS X/i.test(agent)) return "Mac 电脑";
  if (/Linux/i.test(agent)) return "Linux 电脑";
  return "当前设备";
}

export function readDeviceInfo(): ActivationDeviceInfo {
  const fallback = { deviceName: getDeviceName(), deviceCount: 1, maxDevices: 2 };
  try {
    const saved = JSON.parse(localStorage.getItem(DEVICE_INFO_STORAGE_KEY) ?? "null") as Partial<ActivationDeviceInfo> | null;
    if (!saved) return fallback;
    return {
      deviceName: typeof saved.deviceName === "string" && saved.deviceName ? saved.deviceName : fallback.deviceName,
      deviceCount: typeof saved.deviceCount === "number" && saved.deviceCount > 0 ? Math.round(saved.deviceCount) : 1,
      maxDevices: typeof saved.maxDevices === "number" && saved.maxDevices > 0 ? Math.round(saved.maxDevices) : 2,
    };
  } catch {
    return fallback;
  }
}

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
): Promise<ActivationDeviceInfo | null> {
  let response: Response;
  const deviceName = getDeviceName();
  try {
    response = await fetcher(`${apiBaseUrl.replace(/\/+$/, "")}/api/activation/activate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, deviceId, deviceLabel: deviceName }),
    });
  } catch {
    throw new Error("暂时无法连接激活服务，请检查网络后重试。已激活的设备仍可继续使用。");
  }

  let result: ActivationResponse = {};
  try { result = await response.json() as ActivationResponse; }
  catch { throw new Error("激活服务返回异常，请稍后重试。"); }

  if (response.status === 401) return null;
  if (!response.ok) throw new Error(result.message || "激活失败，请稍后重试。");
  if (result.activated !== true) return null;
  return {
    deviceName: result.deviceName ?? result.deviceLabel ?? deviceName,
    deviceCount: result.deviceCount ?? 1,
    maxDevices: result.maxDevices ?? 2,
  };
}

export function activateWithServer(code: string) {
  if (!configuredApiUrl) throw new Error("激活服务暂时不可用，请联系网站管理者。");
  const normalized = normalizeActivationCode(code);
  if (normalized.length !== 16) return Promise.resolve(null);
  return requestServerActivation(code, getOrCreateDeviceId(), configuredApiUrl);
}
