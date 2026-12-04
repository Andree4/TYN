import type { IpcMainEvent, IpcMainInvokeEvent } from "electron";
import type { ToolManifest } from "./tool";

export type InvokeHandler = (
  event: IpcMainInvokeEvent,
  ...args: any[]
) => unknown | Promise<unknown>;
export type MessageHandler = (event: IpcMainEvent, ...args: any[]) => void;
export interface ModuleContext {
  readonly dataRoot: string;
  broadcast(channel: string, payload: unknown): void;
}
export interface DesktopModule {
  readonly handlers: Readonly<Record<string, InvokeHandler>>;
  readonly messages?: Readonly<Record<string, MessageHandler>>;
  dispose(): Promise<void>;
}
export interface ModuleRegistration {
  readonly manifest: ToolManifest;
  readonly invokeChannels: readonly string[];
  readonly messageChannels?: readonly string[];
  load(context: ModuleContext): Promise<DesktopModule>;
}
export type ModuleStatus =
  "inactive" | "activating" | "active" | "deactivating" | "error";
