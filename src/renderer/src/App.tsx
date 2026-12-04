import { AppShell } from '../../platform/renderer/AppShell';
import { rendererModules } from '../../app/renderer-modules';
import { toolsList } from '../../app/catalog';

export const App = () => <AppShell modules={rendererModules} catalog={toolsList} />;
export default App;
