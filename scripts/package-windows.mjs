import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {resolve} from 'node:path';
const template=resolve('node_modules/app-builder-lib/templates/nsis/portable.nsi');
const original=readFileSync(template,'utf8');
const image='    File /oname=$PLUGINSDIR\\splash.bmp "${SPLASH_IMAGE}"\n    BgImage::SetBg $PLUGINSDIR\\splash.bmp\n    BgImage::Redraw';
const normalized=original.replace(/\r\n/g,'\n');
const helper=resolve('resources/transcriptor/bin/tyn-loading.exe');
if(!existsSync(helper)||!normalized.includes(image)||!normalized.includes('    BgImage::Destroy'))throw new Error('Portable template/runtime changed; review the loading integration before packaging');
const custom=normalized.replace(image,`    File /oname=$PLUGINSDIR\\tyn-loading.exe "${helper}"\n    System::Call 'kernel32::GetCurrentProcessId() i.r8'\n    Exec '\"$PLUGINSDIR\\tyn-loading.exe\" $8'`).replace('    BgImage::Destroy',`    FindWindow $9 "TYN.Portable.Loading" "TYN.Loading.$8"\n    StrCmp $9 0 +2\n    SendMessage $9 16 0 0`);
// electron-builder 26 has no custom portable script option. Restore its template
// even after a failed build; modifications exist only for this packaging process.
try {
  writeFileSync(template,custom);
  const result=spawnSync(process.execPath,['node_modules/electron-builder/cli.js','--win','nsis','portable','--publish','never'],{stdio:'inherit',windowsHide:true});
  if(result.error)throw result.error;
  process.exitCode=result.status??1;
} finally {writeFileSync(template,original);}
