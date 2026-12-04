// Developer visual review: separate data and existing PUBLIC reference sessions.
const {app}=require('electron');
const path=require('node:path');const fs=require('node:fs');
const root=path.resolve(__dirname,'..');const data=path.join(root,'labs/integration-transcriptor');
fs.mkdirSync(data,{recursive:true});fs.writeFileSync(path.join(data,'platform-settings.json'),JSON.stringify({isComplete:true}));
app.setAppPath(root);app.setPath('userData',data);app.setName('TYN UX Review');
app.on('browser-window-created',(_event,win)=>{win.setTitle('TYN · Revisión UX');win.on('page-title-updated',event=>event.preventDefault());});
require(path.join(root,'out/main/index.js'));
