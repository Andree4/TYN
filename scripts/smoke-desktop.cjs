// Development smoke test: isolated data and hidden windows; never records audio.
const { app } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const started=performance.now();
const root = path.resolve(__dirname, '..');
const data = path.join(root, 'labs', 'smoke', String(Date.now()));
fs.mkdirSync(data, { recursive: true });
app.setAppPath(root);
app.setPath('userData', data);
let tested = false;let loadingShownAt=0,mainLoadAt=0;
const deadline = setTimeout(() => { console.error('SMOKE FAILED: timeout'); app.exit(1); }, 20000);
app.on('browser-window-created', (_event, win) => {
  // Suppress the production ready-to-show/fallback show calls for this test only.
  const isLoading=win.getTitle() === "TYN · Abriendo";
  win.show = () => {if(isLoading && !loadingShownAt)loadingShownAt=performance.now();};
  if(!isLoading)win.webContents.once("did-start-loading",()=>{if(!mainLoadAt)mainLoadAt=performance.now();});
  win.focus = () => {};
  if(win.getTitle() === "TYN · Abriendo") return;
  if (tested) return;
  tested = true;
  win.webContents.once('did-finish-load', async () => {
    try {
      if(!loadingShownAt || mainLoadAt < loadingShownAt)throw new Error("Main renderer started before loading window");
      const rendererReadyMs=Math.round(performance.now()-started);
      const result = await win.webContents.executeJavaScript(`(async () => {
        const waitFor = async selector => {
          for (let i = 0; i < 100; ++i) {
            const element = document.querySelector(selector);
            if (element) return element;
            await new Promise(resolve => setTimeout(resolve, 50));
          }
          throw new Error('Missing ' + selector + ': ' + document.body.textContent);
        };
        const welcome = await waitFor('[data-testid="welcome-start"]');
        const initial = await window.tynAPI.modules.list();
        if (initial.some(module => module.status !== 'inactive')) throw new Error('Eager module activation');
        welcome.click();
        const card = await waitFor('[data-testid="tool-card-transcriptor"]');
        card.querySelector('button.ui-button.primary').click();
        await waitFor('[data-testid="transcriptor-screen"]');
        const active = await window.tynAPI.modules.list();
        if (active.find(module => module.id === 'transcriptor')?.status !== 'active') throw new Error('Activation failed');
        return { initial, active, screen: 'transcriptor', setupPersisted: (await window.tynAPI.getSetupStatus()).isComplete };
      })()`);
      if (!fs.existsSync(path.join(data, 'platform-settings.json'))) throw new Error('Setup not persisted');

      console.log('SMOKE PASSED ' + JSON.stringify(result));
      fs.writeFileSync(path.join(data, 'smoke-result.json'), JSON.stringify({ ok: true, rendererReadyMs,loadingShownMs:Math.round(loadingShownAt-started),mainLoadMs:Math.round(mainLoadAt-started), ...result }, null, 2));
      clearTimeout(deadline);
      app.quit();
    } catch (error) {
      console.error('SMOKE FAILED', error);
      fs.writeFileSync(path.join(data, 'smoke-result.json'), JSON.stringify({ ok: false, error: String(error) }));
      clearTimeout(deadline); app.exit(1);
    }
  });
});
require(path.join(root, 'out/main/index.js'));
