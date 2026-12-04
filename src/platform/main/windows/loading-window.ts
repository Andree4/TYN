import { BrowserWindow } from "electron";
export function createLoadingWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 360,
    height: 190,
    frame: false,
    resizable: false,
    show: false,
    skipTaskbar: true,
    transparent: true,
    backgroundColor: "#00000000",
    title: "TYN · Abriendo",
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  const html =
    '<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'"><style>html,body{height:100%;margin:0;background:transparent;color:#f4f4f5;font:13px "Segoe UI",sans-serif}main{background:#111113;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;box-sizing:border-box;border:1px solid #343439;border-radius:12px;-webkit-app-region:drag}strong{font-size:24px;letter-spacing:5px}span{color:#aaaab3}.dots{display:flex;gap:9px;color:#82e5b5}.dots i{font-style:normal;animation:pulse 1.2s ease-in-out infinite}.dots i:nth-child(2){animation-delay:.15s}.dots i:nth-child(3){animation-delay:.3s}@keyframes pulse{50%{opacity:.3}}@media(prefers-reduced-motion:reduce){.dots i{animation:none}}</style></head><body><main><strong>TYN</strong><span>Abriendo tu espacio</span><span class="dots"><i>•</i><i>•</i><i>•</i></span></main></body></html>';
  win.once("ready-to-show", () => {
    if (!win.isDestroyed()) win.show();
  });
  void win.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(html));
  return win;
}
