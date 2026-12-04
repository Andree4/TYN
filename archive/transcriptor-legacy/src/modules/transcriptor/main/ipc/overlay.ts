import type { InvokeHandler } from '../../../../platform/contracts/module';
import type { TranscriptorRuntime } from '../runtime';

export function overlayHandlers(runtime: TranscriptorRuntime): Record<string, InvokeHandler> {
  return {
    'overlay:open': () => runtime.overlay.openOverlay(),
    'overlay:close': () => runtime.overlay.closeOverlay(),
    'overlay:toggle-lock': () => runtime.overlay.toggleClickThrough(),
    'overlay:is-locked': () => runtime.overlay.isClickThroughLocked(),
    'overlay:set-ignore-mouse': (_event, ignore) => {
      if (typeof ignore !== 'boolean') throw new Error('Invalid overlay lock');
      return runtime.overlay.setClickThrough(ignore);
    }
  };
}
