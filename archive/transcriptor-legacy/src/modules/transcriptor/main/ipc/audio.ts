import type { InvokeHandler, MessageHandler } from '../../../../platform/contracts/module';
import type { AudioCaptureConfig } from '../../shared/audio.types';
import type { TranscriptorRuntime } from '../runtime';

export function audioHandlers(runtime: TranscriptorRuntime): Record<string, InvokeHandler> {
  return {
    'permissions:check-mic': () => runtime.permissions.checkMicrophoneAccess(),
    'permissions:open-settings': () => runtime.permissions.openSystemPrivacySettings(),
    'audio:get-processes': () => runtime.bridge.getProcesses(),
    'audio:start-capture': async (_event, config?: AudioCaptureConfig & { targetPid?: number }) => {
      runtime.bridge.startCapture(config?.targetPid ?? 0);
      return runtime.audio.startCapture(config);
    },
    'audio:stop-capture': async () => {
      runtime.bridge.stopCapture();
      return runtime.audio.stopCapture();
    },
    'audio:is-capturing': () => runtime.bridge.isCapturing() || runtime.audio.isCapturing()
  };
}
export function audioMessages(runtime: TranscriptorRuntime): Record<string, MessageHandler> {
  return {
    'audio:feed-chunk': (_event, channel, data, sampleRate) => {
      if (!runtime.audio.isCapturing()) return;
      if (!['mic', 'system'].includes(channel) || !(data instanceof Float32Array) ||
          !Number.isFinite(sampleRate) || sampleRate < 8000 || sampleRate > 192000 || data.length > 192000)
        throw new Error('Invalid audio chunk');
      runtime.audio.feedAudioChunk(channel, data, sampleRate);
    }
  };
}
