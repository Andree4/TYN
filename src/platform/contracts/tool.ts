export type ToolStatus = "ready" | "beta" | "coming_soon";
export type ToolCategory = "audio" | "media" | "system" | "vision";

export interface ToolMode {
  id: string;
  name: string;
  badge?: string;
  description?: string;
  isDefault?: boolean;
}

export interface ToolCommand {
  id: string;
  name: string;
  shortcut?: string;
  action?: string;
}

export interface ToolManifest {
  id: string;
  name: string;
  description: string;
  icon: string;
  status: ToolStatus;
  badge?: string;
  footer?: string;
  category: ToolCategory;
  commands?: ToolCommand[];
  modes?: ToolMode[];
}

export function defineTool(manifest: ToolManifest): ToolManifest {
  return manifest;
}
