import { createContext, useContext } from "react";
import type { ActivationDeviceInfo } from "@/lib/activationApi";

export type ActivationContextValue = {
  activated: boolean;
  deviceInfo: ActivationDeviceInfo;
  requestActivation: () => void;
  activate: (code: string) => Promise<boolean>;
  deactivate: () => void;
};

export const ActivationContext = createContext<ActivationContextValue | null>(null);

export function useActivation() {
  const value = useContext(ActivationContext);
  if (!value) throw new Error("useActivation must be used inside ActivationProvider");
  return value;
}
