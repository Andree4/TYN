import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { DualMeetingView } from '../src/modules/transcriptor/renderer/views/DualMeetingView';
import { useTranscriptorStore } from '../src/modules/transcriptor/renderer/store/useTranscriptorStore';
import { useAudioStore } from '../src/modules/transcriptor/renderer/store/useAudioStore';
import type { TranscribedSegment } from '../src/modules/transcriptor/shared/transcription.types';
import type { TynAPI } from '../src/shared/types';

describe('Task 3: DualMeetingView (Grabador de Reuniones - Pista Dual)', () => {
  let mockStartTranscriptor: ReturnType<typeof vi.fn>;
  let mockStopTranscriptor: ReturnType<typeof vi.fn>;
  let mockUnsubTranscriptorSegment: ReturnType<typeof vi.fn>;
  let mockUnsubTranscriptorStatus: ReturnType<typeof vi.fn>;
  let mockUnsubAudioTelemetry: ReturnType<typeof vi.fn>;
  let mockUnsubAudioSegment: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.clearAllMocks();

    mockStartTranscriptor = vi.fn().mockResolvedValue(true);
    mockStopTranscriptor = vi.fn().mockResolvedValue(true);
    mockUnsubTranscriptorSegment = vi.fn();
    mockUnsubTranscriptorStatus = vi.fn();
    mockUnsubAudioTelemetry = vi.fn();
    mockUnsubAudioSegment = vi.fn();

    // Reset store states
    useTranscriptorStore.setState({
      segments: [],
      partialSegment: null,
      isActive: false,
      mode: 'dual_meeting'
    });

    useAudioStore.setState({
      isCapturing: false,
      micLevel: 0,
      systemLevel: 0,
      isSpeaking: false,
      lastSegment: null
    });

    window.tynAPI = {
      transcriptor: {
        start: mockStartTranscriptor,
        stop: mockStopTranscriptor,
        setMode: vi.fn().mockResolvedValue(true),
        onSegment: vi.fn().mockReturnValue(mockUnsubTranscriptorSegment),
        onStatus: vi.fn().mockReturnValue(mockUnsubTranscriptorStatus)
      },
      audio: {
        startCapture: vi.fn().mockResolvedValue(true),
        stopCapture: vi.fn().mockResolvedValue(true),
        isCapturing: vi.fn().mockResolvedValue(false),
        feedAudioChunk: vi.fn(),
        onTelemetry: vi.fn().mockReturnValue(mockUnsubAudioTelemetry),
        onSpeechSegment: vi.fn().mockReturnValue(mockUnsubAudioSegment),
        openPrivacySettings: vi.fn().mockResolvedValue(undefined)
      }
    } as unknown as TynAPI;

    // Mock scrollIntoView for JSDOM
    window.HTMLElement.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    // @ts-ignore
    delete window.tynAPI;
  });

  it('1. Renders header, dual waveform meters, and start transcription button', () => {
    const handleBack = vi.fn();
    render(<DualMeetingView onBackToHub={handleBack} />);

    // Title
    expect(screen.getByText('Grabador de Reuniones (Pista Dual)')).toBeDefined();

    // Subtitle explaining physical channel separation
    expect(screen.getByText(/Separación física de canales/i)).toBeDefined();

    // Status pill when idle: "LISTO"
    expect(screen.getByText('LISTO')).toBeDefined();

    // Action button: "Iniciar Grabación"
    const startBtn = screen.getByRole('button', { name: /Iniciar Grabación/i });
    expect(startBtn).toBeDefined();

    // Limpiar button should NOT be present when no segments exist
    expect(screen.queryByRole('button', { name: /Limpiar/i })).toBeNull();

    // Dual waveform meters
    expect(screen.getByText('MICRÓFONO LOCAL (TÚ)')).toBeDefined();
    expect(screen.getByText('INTERLOCUTOR (WASAPI LOOPBACK)')).toBeDefined();

    // Empty state message
    expect(screen.getByText('No hay transcripciones registradas')).toBeDefined();

    // Back button
    const backBtn = screen.getByRole('button', { name: /Volver/i });
    expect(backBtn).toBeDefined();
    fireEvent.click(backBtn);
    expect(handleBack).toHaveBeenCalledTimes(1);
  });

  it('2. Renders conversation segments separated by speaker (TÚ vs INTERLOCUTOR) with translations', () => {
    const sampleSegments: TranscribedSegment[] = [
      {
        id: 'seg_1',
        speaker: 'TÚ',
        startTime: 0,
        endTime: 2.5,
        text: 'Hola, bienvenidos a la reunión de arquitectura técnica.',
        translatedText: 'Hello, welcome to the technical architecture meeting.',
        confidence: 0.98,
        language: 'es',
        isPartial: false,
        timestamp: 1700000000000
      },
      {
        id: 'seg_2',
        speaker: 'INTERLOCUTOR',
        startTime: 3.0,
        endTime: 6.2,
        text: 'Thanks! We have verified the dual channel audio pipeline.',
        translatedText: '¡Gracias! Hemos verificado el pipeline de audio de canal dual.',
        confidence: 0.95,
        language: 'en',
        isPartial: false,
        timestamp: 1700000010000
      }
    ];

    act(() => {
      useTranscriptorStore.setState({ segments: sampleSegments });
    });

    render(<DualMeetingView />);

    // Empty state should be gone
    expect(screen.queryByText('No hay transcripciones registradas')).toBeNull();

    // Verify speaker tags
    expect(screen.getByText('TÚ')).toBeDefined();
    expect(screen.getByText('INTERLOCUTOR')).toBeDefined();

    // Verify original texts
    expect(screen.getByText('Hola, bienvenidos a la reunión de arquitectura técnica.')).toBeDefined();
    expect(screen.getByText('Thanks! We have verified the dual channel audio pipeline.')).toBeDefined();

    // Verify translated texts
    expect(screen.getByText('Hello, welcome to the technical architecture meeting.')).toBeDefined();
    expect(screen.getByText('¡Gracias! Hemos verificado el pipeline de audio de canal dual.')).toBeDefined();

    // Verify Limpiar button is visible now that segments exist
    expect(screen.getByRole('button', { name: /Limpiar/i })).toBeDefined();
  });

  it('3. Toggles recording when clicking the control button', async () => {
    render(<DualMeetingView />);

    const controlBtn = screen.getByRole('button', { name: /Iniciar Grabación/i });
    expect(controlBtn).toBeDefined();
    expect(screen.getByText('LISTO')).toBeDefined();

    // Click to start recording
    await act(async () => {
      fireEvent.click(controlBtn);
    });

    expect(mockStartTranscriptor).toHaveBeenCalledTimes(1);

    // In store, simulate isActive = true
    act(() => {
      useTranscriptorStore.setState({ isActive: true });
    });

    // Button should now be "Detener Grabación"
    const stopBtn = screen.getByRole('button', { name: /Detener Grabación/i });
    expect(stopBtn).toBeDefined();

    // Status pill should now be "GRABANDO"
    expect(screen.getByText('GRABANDO')).toBeDefined();

    // Click to stop recording
    await act(async () => {
      fireEvent.click(stopBtn);
    });

    expect(mockStopTranscriptor).toHaveBeenCalledTimes(1);
  });

  it('4. Clears segments when clicking the Limpiar button', () => {
    const sampleSegments: TranscribedSegment[] = [
      {
        id: 'seg_1',
        speaker: 'TÚ',
        startTime: 0,
        endTime: 2.0,
        text: 'Segmento a eliminar',
        translatedText: null,
        confidence: 0.9,
        language: 'es',
        isPartial: false,
        timestamp: 1700000000000
      }
    ];

    act(() => {
      useTranscriptorStore.setState({ segments: sampleSegments });
    });

    render(<DualMeetingView />);

    expect(screen.getByText('Segmento a eliminar')).toBeDefined();
    const clearBtn = screen.getByRole('button', { name: /Limpiar/i });

    act(() => {
      fireEvent.click(clearBtn);
    });

    // Store segments should be empty
    expect(useTranscriptorStore.getState().segments).toEqual([]);
    expect(screen.getByText('No hay transcripciones registradas')).toBeDefined();
    expect(screen.queryByRole('button', { name: /Limpiar/i })).toBeNull();
  });

  it('5. Renders live partial speech card with pulsing indicator', () => {
    const partial: TranscribedSegment = {
      id: 'partial_live',
      speaker: 'TÚ',
      startTime: 0,
      endTime: 1.2,
      text: 'Estoy diciendo una frase en este momento...',
      confidence: 0.85,
      language: 'es',
      isPartial: true,
      timestamp: 1700000020000
    };

    act(() => {
      useTranscriptorStore.setState({ partialSegment: partial });
    });

    render(<DualMeetingView />);

    // Text of partial speech
    expect(screen.getByText('Estoy diciendo una frase en este momento...')).toBeDefined();

    // Live status indication
    expect(screen.getByText(/Transcribiendo en vivo\.\.\./i)).toBeDefined();
  });

  it('6. Subscribes to listeners on mount and unhooks on unmount', () => {
    const { unmount } = render(<DualMeetingView />);

    expect(window.tynAPI.transcriptor?.onSegment).toHaveBeenCalled();
    expect(window.tynAPI.transcriptor?.onStatus).toHaveBeenCalled();
    expect(window.tynAPI.audio?.onTelemetry).toHaveBeenCalled();
    expect(window.tynAPI.audio?.onSpeechSegment).toHaveBeenCalled();

    unmount();

    expect(mockUnsubTranscriptorSegment).toHaveBeenCalled();
    expect(mockUnsubTranscriptorStatus).toHaveBeenCalled();
    expect(mockUnsubAudioTelemetry).toHaveBeenCalled();
    expect(mockUnsubAudioSegment).toHaveBeenCalled();
  });
});
