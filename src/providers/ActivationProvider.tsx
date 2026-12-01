import { useMemo, useState, type ReactNode } from "react";
import { ActivationDialog } from "@/components/ActivationDialog";
import { ACTIVATION_STORAGE_KEY } from "@/lib/activation";
import { activateWithServer, DEVICE_INFO_STORAGE_KEY, readDeviceInfo } from "@/lib/activationApi";
import { ActivationContext, type ActivationContextValue } from "@/providers/activationContext";

function readActivation() {
  try { return localStorage.getItem(ACTIVATION_STORAGE_KEY) === "1"; }
  catch { return false; }
}

export function ActivationProvider({ children }: { children: ReactNode }) {
  const [activated, setActivated] = useState(readActivation);
  const [deviceInfo, setDeviceInfo] = useState(readDeviceInfo);
  const [open, setOpen] = useState(false);

  const value = useMemo<ActivationContextValue>(() => ({
    activated,
    deviceInfo,
    requestActivation: () => { if (!activated) setOpen(true); },
    activate: async (code: string) => {
      const result = await activateWithServer(code);
      if (!result) return false;
      try {
        localStorage.setItem(ACTIVATION_STORAGE_KEY, "1");
        localStorage.setItem(DEVICE_INFO_STORAGE_KEY, JSON.stringify(result));
      } catch { /* Activation still works for this tab when storage is unavailable. */ }
      setDeviceInfo(result);
      setActivated(true);
      return true;
    },
    deactivate: () => {
      try {
        localStorage.removeItem(ACTIVATION_STORAGE_KEY);
        localStorage.removeItem(DEVICE_INFO_STORAGE_KEY);
      } catch { /* The in-memory state still returns to visitor mode. */ }
      setOpen(false);
      setDeviceInfo(readDeviceInfo());
      setActivated(false);
    },
  }), [activated, deviceInfo]);

  return (
    <ActivationContext.Provider value={value}>
      {children}
      <ActivationDialog open={open} onClose={() => setOpen(false)} onActivate={value.activate} />
    </ActivationContext.Provider>
  );
}
