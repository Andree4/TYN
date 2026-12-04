import type { InvokeHandler } from '../../../../platform/contracts/module';
import type { TranscriptorRuntime } from '../runtime';

export function transcriptionHandlers(runtime: TranscriptorRuntime): Record<string, InvokeHandler> {
  return {
    'transcription:start': (_event, options?: { targetPid?: number }) => {
      const pid = options?.targetPid ?? 0;
      if (!Number.isSafeInteger(pid) || pid < 0) throw new Error('Invalid process id');
      return runtime.start(pid);
    },
    'transcription:stop': () => runtime.stop(),
    'transcription:is-active': () => runtime.transcription?.isActive() ?? false,
    'transcription:get-mode': () => runtime.mode,
    'transcription:set-mode': (_event, mode) => {
      if (!['ghost', 'persistent', 'dual_meeting', 'batch_files', 'history'].includes(mode))
        throw new Error('Invalid transcription mode');
      runtime.mode = mode;
      runtime.transcription?.setMode(mode);
    }
  };
}
