/** Legacy onboarding profile; migrates to per-module setup in the next stage. */
export type HardwareProfile = "gpu_turbo" | "cpu_light" | "cloud_api";
export interface SetupStatus {
  isComplete: boolean;
  hardwareProfile?: HardwareProfile;
}
export interface AppInfo {
  version: string;
  name: string;
}
