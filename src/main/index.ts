import { startDesktop } from '../platform/main/bootstrap';
import { desktopModules } from '../app/desktop-modules';
import { guardConsolePipes } from '../platform/main/logging';

guardConsolePipes();
void startDesktop(desktopModules).catch(error => {
  console.error('TYN could not start:', error);
});
