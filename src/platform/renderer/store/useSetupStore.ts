import { create } from "zustand";
import type { HardwareProfile } from "../../shared/app.types";

export interface SetupState {
  isSetupComplete: boolean;
  hardwareProfile: HardwareProfile;
  isMicGranted: boolean;
  setHardwareProfile: (profile: HardwareProfile) => void;
  setMicGranted: (granted: boolean) => void;
  completeSetup: (profile?: HardwareProfile) => Promise<void>;
  checkStatus: () => Promise<void>;
}

export const useSetupStore = create<SetupState>((set, get) => ({
  isSetupComplete: false,
  hardwareProfile: "gpu_turbo",
  isMicGranted: false,
  setHardwareProfile: (profile: HardwareProfile) =>
    set({ hardwareProfile: profile }),
  setMicGranted: (granted: boolean) => set({ isMicGranted: granted }),
  completeSetup: async (profile?: HardwareProfile) => {
    const targetProfile = profile || get().hardwareProfile;
    if (typeof window !== "undefined" && window.tynAPI?.completeSetup) {
      try {
        await window.tynAPI.completeSetup(targetProfile);
      } catch (err) {
        throw err;
      }
    }
    set({ isSetupComplete: true, hardwareProfile: targetProfile });
  },
  checkStatus: async () => {
    if (typeof window !== "undefined" && window.tynAPI) {
      if (window.tynAPI.getSetupStatus) {
        try {
          const status = await window.tynAPI.getSetupStatus();
          if (status) {
            set((state) => ({
              isSetupComplete: Boolean(status.isComplete),
              hardwareProfile: status.hardwareProfile || state.hardwareProfile,
            }));
          }
        } catch (err) {
          console.error("Failed to get setup status:", err);
        }
      }
    }
  },
}));
