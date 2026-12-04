import { dialog, BrowserWindow } from 'electron';
import { statSync } from 'node:fs';
import type { InvokeHandler } from '../../../../platform/contracts/module';
import type { TranscriptorRuntime } from '../runtime';
import { isSupportedMediaFile } from '../batch/media-decoder.service';

export function batchHandlers(runtime: TranscriptorRuntime): Record<string, InvokeHandler> {
  return {
    'batch:select-files': async event => {
      const options = { properties: ['openFile', 'multiSelections'] as ('openFile' | 'multiSelections')[],
        filters: [{ name: 'Audio y video', extensions: ['mp3','wav','m4a','ogg','flac','mp4','mkv','mov','webm','avi','aac'] }] };
      const parent = event?.sender ? BrowserWindow.fromWebContents(event.sender) : BrowserWindow.getFocusedWindow();
      const result = parent ? await dialog.showOpenDialog(parent, options) : await dialog.showOpenDialog(options);
      return result.canceled ? [] : result.filePaths;
    },
    'batch:add-files': (_event, paths: string[]) => {
      if (!Array.isArray(paths) || paths.length > 500 || paths.some(p => typeof p !== 'string' || !isSupportedMediaFile(p)))
        throw new Error('Invalid media files');
      const files = paths.map(file => {
        const stat = statSync(file);
        if (!stat.isFile()) throw new Error('Expected a file');
        return { path: file, size: stat.size };
      });
      return files.map(file => runtime.batch.addFile(file.path, file.size));
    },
    'batch:get-queue': () => runtime.batch.getQueue(),
    'batch:remove-job': (_event, id) => runtime.batch.removeJob(id),
    'batch:clear-queue': () => runtime.batch.clearQueue(),
    'batch:start': (_event, options) => runtime.batch.startBatch(options),
    'batch:cancel': (_event, id) => runtime.batch.cancelJob(id)
  };
}
