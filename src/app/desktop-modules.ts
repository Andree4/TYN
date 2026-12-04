import { transcriptorRegistration } from "../modules/transcriptor/registration";
/** Composition root is the only place that chooses installed backends. */
export const desktopModules = [transcriptorRegistration];
