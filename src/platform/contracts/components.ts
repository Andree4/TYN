export interface ComponentStatus {
  id: string;
  name: string;
  license: string;
  bytes: number;
  downloaded: number;
  status:
    "missing" | "checking" | "downloading" | "verifying" | "ready" | "error";
  error?: string;
}
