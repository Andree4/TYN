import React, { useEffect, useState, useRef } from 'react';
import {
  UploadCloud,
  FolderUp,
  Play,
  Trash2,
  FileVideo,
  FileAudio,
  Clock
} from 'lucide-react';
import { useBatchStore } from '../store/useBatchStore';
import { Button, StatusPill, useToast } from '../../../../platform/renderer/components/ui/index';
import type { ExportFormat } from '../../shared/database.types';
import type { BatchJobStatus } from '../../shared/batch.types';

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const BatchTranscriptionView: React.FC = () => {
  const {
    queue,
    isProcessing,
    selectedLanguage,
    selectedTargetLanguage,
    addFiles,
    removeJob,
    clearQueue,
    startBatch,
    setLanguage,
    setTargetLanguage,
    loadQueue,
    initBatchListeners
  } = useBatchStore();

  const { toast } = useToast();
  const [isDragging, setIsDragging] = useState(false);
  const [isExporting, setIsExporting] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    loadQueue();
    const unsub = initBatchListeners();
    return () => unsub();
  }, [loadQueue, initBatchListeners]);

  const handleSelectFiles = async () => {
    try {
      if (typeof window !== 'undefined' && window.tynAPI?.batch?.selectFiles) {
        const filePaths = await window.tynAPI.batch.selectFiles();
        if (filePaths && filePaths.length > 0) {
          await addFiles(filePaths);
          toast.success(`${filePaths.length} archivo(s) agregado(s) a la cola`);
          return;
        }
      }
      fileInputRef.current?.click();
    } catch (err) {
      console.error('Failed to select files:', err);
      fileInputRef.current?.click();
    }
  };

  const handleFileInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length > 0) {
      const paths = files.map((f: any) => f.path || f.name);
      await addFiles(paths);
      toast.success(`${paths.length} archivo(s) agregado(s) a la cola`);
    }
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);

    const droppedFiles = Array.from(e.dataTransfer.files || []);
    const validPaths = droppedFiles
      .map((f: any) => f.path || f.name)
      .filter(Boolean) as string[];

    if (validPaths.length > 0) {
      await addFiles(validPaths);
      toast.success(`${validPaths.length} archivo(s) recibido(s)`);
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleStartProcessing = async () => {
    if (queue.length === 0 || isProcessing) return;
    try {
      const started = await startBatch();
      if (started) {
        toast.info('Procesamiento de lotes iniciado');
      }
    } catch (err) {
      console.error('Failed to start batch:', err);
      toast.error('Error al iniciar el procesamiento');
    }
  };

  const handleExport = async (jobId: string, format: ExportFormat) => {
    const exportKey = `${jobId}_${format}`;
    setIsExporting(exportKey);
    try {
      if (typeof window !== 'undefined' && window.tynAPI?.database?.exportSession) {
        const content = await window.tynAPI.database.exportSession(jobId, format);
        if (content !== undefined) {
          if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(content).catch(() => {});
          }
          if (
            typeof window !== 'undefined' &&
            typeof window.URL !== 'undefined' &&
            typeof window.URL.createObjectURL === 'function'
          ) {
            try {
              const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
              const url = window.URL.createObjectURL(blob);
              if (typeof process === 'undefined' || process.env?.NODE_ENV !== 'test') {
                const link = document.createElement('a');
                link.href = url;
                link.download = `lote-${jobId}.${format}`;
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                window.URL.revokeObjectURL(url);
              }
            } catch {
              // Ignore JSDOM errors
            }
          }
          toast.success(`Exportado a .${format.toUpperCase()} con éxito`);
        }
      }
    } catch (err) {
      console.error('Failed to export session:', err);
      toast.error('Error al exportar sesión');
    } finally {
      setIsExporting(null);
    }
  };

  const renderStatusPill = (status: BatchJobStatus) => {
    switch (status) {
      case 'pending':
        return <StatusPill variant="ready" label="PENDIENTE" />;
      case 'decoding':
        return <StatusPill variant="busy" label="DECODIFICANDO" />;
      case 'transcribing':
        return <StatusPill variant="busy" label="TRANSCRIBIENDO" />;
      case 'completed':
        return <StatusPill variant="online" label="COMPLETADO" />;
      case 'error':
        return <StatusPill variant="error" label="ERROR" />;
      default:
        return <StatusPill variant="upcoming" label={status.toUpperCase()} />;
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-[#0B0F0E] text-[#E2E8F0] overflow-hidden">
      {/* 1. DROPZONE HEADER AREA */}
      <div className="p-6 pb-4 border-b border-[#1F2C28] bg-[#0E1412] shrink-0">
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileInputChange}
          multiple
          accept=".mp3,.wav,.m4a,.mp4,.aac,.flac,.ogg,.webm,.mkv,.avi,.mov"
          className="hidden"
          data-testid="batch-file-input"
        />
        <div
          data-testid="batch-dropzone"
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          className={`flex flex-col items-center justify-center p-6 border-2 border-dashed rounded-xl transition-all duration-200 cursor-pointer ${
            isDragging
              ? 'border-[#34D399] bg-[#19221F]'
              : 'border-[#1F2C28] bg-[#131A18] hover:border-[#2D3E39] hover:bg-[#161F1C]'
          }`}
          onClick={handleSelectFiles}
        >
          <div className="w-12 h-12 rounded-full bg-[#101413] border border-[#1F2C28] flex items-center justify-center text-[#34D399] mb-3 shadow-inner">
            <UploadCloud className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-semibold text-[#E2E8F0] mb-1">
            Arrastra y suelta archivos de audio o video
          </h3>
          <p className="text-xs text-[#889993] mb-3 text-center max-w-sm">
            Formatos soportados: MP3, WAV, M4A, OGG, FLAC, MP4, MKV, MOV, WEBM, AVI
          </p>
          <Button
            variant="secondary"
            size="sm"
            icon={<FolderUp className="w-3.5 h-3.5" />}
            onClick={(e) => {
              e.stopPropagation();
              handleSelectFiles();
            }}
          >
            Explorar Archivos
          </Button>
        </div>

        {/* 2. CONFIGURATION BAR */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 p-3 bg-[#131A18] border border-[#1F2C28] rounded-lg">
          <div className="flex flex-wrap items-center gap-6">
            <div className="flex items-center gap-2">
              <label
                htmlFor="batch-source-language"
                className="text-xs font-medium text-[#889993]"
              >
                Idioma Origen:
              </label>
              <select
                id="batch-source-language"
                aria-label="Idioma Origen"
                value={selectedLanguage}
                onChange={(e) => setLanguage(e.target.value)}
                className="text-xs bg-[#101413] border border-[#1F2C28] text-[#E2E8F0] rounded px-2.5 py-1 outline-none focus:border-[#34D399]"
              >
                <option value="es">Español (es)</option>
                <option value="en">Inglés (en)</option>
                <option value="auto">Autodetectar</option>
                <option value="fr">Francés (fr)</option>
                <option value="de">Alemán (de)</option>
                <option value="pt">Portugués (pt)</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <label
                htmlFor="batch-target-language"
                className="text-xs font-medium text-[#889993]"
              >
                Traducir A:
              </label>
              <select
                id="batch-target-language"
                aria-label="Traducir A"
                value={selectedTargetLanguage || ''}
                onChange={(e) => setTargetLanguage(e.target.value ? e.target.value : null)}
                className="text-xs bg-[#101413] border border-[#1F2C28] text-[#E2E8F0] rounded px-2.5 py-1 outline-none focus:border-[#34D399]"
              >
                <option value="">Sin traducción</option>
                <option value="en">Inglés (en)</option>
                <option value="es">Español (es)</option>
                <option value="fr">Francés (fr)</option>
                <option value="de">Alemán (de)</option>
              </select>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#101413] text-[#34D399] border border-[#2D3E39]">
              Whisper Turbo
            </span>
            <span className="text-[11px] text-[#566560]">
              Decodificación pura en RAM
            </span>
          </div>
        </div>
      </div>

      {/* 3. QUEUE TABLE / LIST */}
      <div className="flex-1 flex flex-col p-6 overflow-hidden">
        <div className="flex items-center justify-between mb-3 shrink-0">
          <div className="flex items-center gap-2">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-[#889993]">
              Cola de Transcripción
            </h4>
            <span className="text-xs font-mono px-2 py-0.2 rounded-full bg-[#131A18] border border-[#1F2C28] text-[#34D399]">
              {queue.length}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <Button
              variant="secondary"
              size="sm"
              icon={<Trash2 className="w-3.5 h-3.5" />}
              disabled={queue.length === 0 || isProcessing}
              onClick={clearQueue}
            >
              Limpiar Cola
            </Button>
            <Button
              variant="primary"
              size="sm"
              icon={<Play className="w-3.5 h-3.5" />}
              isLoading={isProcessing}
              disabled={queue.length === 0 || isProcessing}
              onClick={handleStartProcessing}
            >
              Iniciar Procesamiento
            </Button>
          </div>
        </div>

        {queue.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center border border-[#1F2C28] rounded-xl bg-[#131A18]/50 p-8 text-center">
            <Clock className="w-8 h-8 text-[#566560] mb-2" />
            <p className="text-xs font-medium text-[#889993]">No hay archivos en la cola</p>
            <p className="text-[11px] text-[#566560] mt-1">
              Selecciona o arrastra archivos multimedia para comenzar.
            </p>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto border border-[#1F2C28] rounded-xl bg-[#131A18] overflow-hidden flex flex-col">
            <div className="grid grid-cols-12 gap-2 p-3 border-b border-[#1F2C28] bg-[#0E1412] text-[11px] font-semibold text-[#889993] uppercase tracking-wider shrink-0">
              <div className="col-span-4">Archivo</div>
              <div className="col-span-2">Tamaño</div>
              <div className="col-span-2">Estado</div>
              <div className="col-span-2">Progreso</div>
              <div className="col-span-2 text-right">Acciones</div>
            </div>

            <div className="divide-y divide-[#1F2C28] overflow-y-auto flex-1">
              {queue.map((job) => {
                const isCompleted = job.status === 'completed';
                const isError = job.status === 'error';
                const isRunning = job.status === 'decoding' || job.status === 'transcribing';

                return (
                  <div
                    key={job.id}
                    className="grid grid-cols-12 gap-2 p-3 items-center hover:bg-[#161F1C] transition-colors"
                  >
                    {/* Archivo */}
                    <div className="col-span-4 flex items-center gap-2.5 min-w-0">
                      <div className="w-7 h-7 rounded bg-[#101413] border border-[#1F2C28] flex items-center justify-center text-[#889993] shrink-0">
                        {job.fileName.match(/\.(mp4|mkv|mov|webm|avi)$/i) ? (
                          <FileVideo className="w-3.5 h-3.5 text-[#60A5FA]" />
                        ) : (
                          <FileAudio className="w-3.5 h-3.5 text-[#34D399]" />
                        )}
                      </div>
                      <div className="truncate">
                        <p className="text-xs font-medium text-[#E2E8F0] truncate" title={job.filePath}>
                          {job.fileName}
                        </p>
                        {job.error && (
                          <p className="text-[10px] text-[#FB7185] truncate mt-0.5">
                            {job.error}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Tamaño */}
                    <div className="col-span-2 text-xs font-mono text-[#889993]">
                      {formatFileSize(job.fileSize)}
                    </div>

                    {/* Estado */}
                    <div className="col-span-2">
                      {renderStatusPill(job.status)}
                    </div>

                    {/* Progreso */}
                    <div className="col-span-2 flex flex-col justify-center">
                      <div className="flex items-center justify-between text-[10px] font-mono text-[#889993] mb-1">
                        <span>{job.progress}%</span>
                        {job.etaString && isRunning && (
                          <span className="text-[#566560]">ETA: {job.etaString}</span>
                        )}
                      </div>
                      <div className="w-full h-1.5 bg-[#101413] rounded-full overflow-hidden border border-[#1F2C28]">
                        <div
                          className={`h-full transition-all duration-300 rounded-full ${
                            isError
                              ? 'bg-[#FB7185]'
                              : isCompleted
                              ? 'bg-[#34D399]'
                              : 'bg-[#34D399]'
                          }`}
                          style={{ width: `${job.progress}%` }}
                        />
                      </div>
                    </div>

                    {/* Acciones */}
                    <div className="col-span-2 flex items-center justify-end gap-1.5">
                      {isCompleted ? (
                        <div className="flex items-center gap-1">
                          <Button
                            variant="secondary"
                            size="sm"
                            className="!px-1.5 !py-0.5 !text-[10px]"
                            isLoading={isExporting === `${job.id}_srt`}
                            onClick={() => handleExport(job.id, 'srt')}
                          >
                            .SRT
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            className="!px-1.5 !py-0.5 !text-[10px]"
                            isLoading={isExporting === `${job.id}_vtt`}
                            onClick={() => handleExport(job.id, 'vtt')}
                          >
                            .VTT
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            className="!px-1.5 !py-0.5 !text-[10px]"
                            isLoading={isExporting === `${job.id}_txt`}
                            onClick={() => handleExport(job.id, 'txt')}
                          >
                            .TXT
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            className="!px-1.5 !py-0.5 !text-[10px]"
                            isLoading={isExporting === `${job.id}_json`}
                            onClick={() => handleExport(job.id, 'json')}
                          >
                            .JSON
                          </Button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          aria-label="Eliminar trabajo"
                          disabled={isRunning}
                          onClick={() => removeJob(job.id)}
                          className="p-1 rounded text-[#889993] hover:text-[#FB7185] hover:bg-[#101413] transition-colors disabled:opacity-30 disabled:pointer-events-none"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default BatchTranscriptionView;
