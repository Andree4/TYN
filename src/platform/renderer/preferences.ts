export interface AppearancePreferences {
  theme: "dark" | "light" | "system";
  density: "comfortable" | "compact";
  reduceMotion: boolean;
  zoom: number;
}
export const defaultAppearance: AppearancePreferences = {
  theme: "dark",
  density: "comfortable",
  reduceMotion: false,
  zoom: 1,
};
export function loadAppearance(): AppearancePreferences {
  try {
    const s = JSON.parse(localStorage.getItem("tyn.appearance.v1") ?? "{}");
    return {
      theme: ["dark", "light", "system"].includes(s.theme) ? s.theme : "dark",
      density: s.density === "compact" ? "compact" : "comfortable",
      reduceMotion: s.reduceMotion === true,
      zoom: [0.9, 1, 1.1, 1.2].includes(s.zoom) ? s.zoom : 1,
    };
  } catch {
    return { ...defaultAppearance };
  }
}
export function applyAppearance(s: AppearancePreferences): void {
  const light =
    s.theme === "light" ||
    (s.theme === "system" &&
      window.matchMedia?.("(prefers-color-scheme: light)").matches);
  document.documentElement.dataset.theme = light ? "light" : "dark";
  document.documentElement.dataset.density = s.density;
  document.documentElement.dataset.reduceMotion = String(s.reduceMotion);
  window.tynAPI?.setZoom?.(s.zoom);
}
export function saveAppearance(s: AppearancePreferences): void {
  localStorage.setItem("tyn.appearance.v1", JSON.stringify(s));
  applyAppearance(s);
}
