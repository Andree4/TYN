export type {
  HardwareProfile,
  SetupStatus,
  AppInfo,
} from "../platform/shared/app.types";
export * from "../modules/transcriptor/shared/database.types";
import type {
  HardwareProfile,
  SetupStatus,
  AppInfo,
} from "../platform/shared/app.types";
export interface MicrophonePermissionStatus {
  granted: boolean;
  details?: string;
}
export interface OverlayAPI {
  state(): Promise<{
    visible: boolean;
    locked: boolean;
    layout?: "subtitles" | "columns";
  }>;
  onStateChanged(
    callback: (state: {
      visible: boolean;
      locked: boolean;
      layout?: "subtitles" | "columns";
    }) => void,
  ): () => void;
  open(layout?: "subtitles" | "columns"): Promise<void>;
  close(): Promise<void>;
  toggleLock(): Promise<boolean>;
  isLocked(): Promise<boolean>;
  setIgnoreMouse(ignore: boolean, forward?: boolean): Promise<void>;
  onLockChanged(callback: (locked: boolean) => void): () => void;
}
export interface TynAPI {
  workspace?: import("../modules/transcriptor/shared/workspace").WorkspaceAPI;
  modules?: {
    list(): Promise<{ id: string; status: string }[]>;
    activate(id: string): Promise<{ id: string; status: string }>;
  };
  getAppInfo(): Promise<AppInfo>;
  getSetupStatus(): Promise<SetupStatus>;
  completeSetup(profile: HardwareProfile): Promise<SetupStatus>;
  checkMicrophonePermission(): Promise<MicrophonePermissionStatus>;
  openPrivacySettings(): Promise<void>;
  setZoom?(factor: number): void;
  minimize(): void;
  maximize(): void;
  close(): void;
  overlay: OverlayAPI;
}
declare global {
  interface Window {
    tynAPI: TynAPI;
  }
}
