import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { OnboardingView } from '../src/platform/renderer/views/OnboardingView';
import { useSetupStore } from '../src/platform/renderer/store/useSetupStore';

describe('Platform onboarding', () => {
  const complete = vi.fn(); const permissions = vi.fn();
  beforeEach(() => {
    vi.clearAllMocks(); complete.mockResolvedValue({ isComplete: true });
    useSetupStore.setState({ isSetupComplete: false, hardwareProfile: 'gpu_turbo', isMicGranted: false });
    window.tynAPI = { completeSetup: complete, checkMicrophonePermission: permissions,
      getSetupStatus: vi.fn().mockResolvedValue({ isComplete: true }) } as any;
  });
  it('introduces the tool suite without selecting a speech engine or opening the microphone', () => {
    render(<OnboardingView />);
    expect(screen.getByText(/TOOLS YOU NEED/i)).toBeDefined();
    expect(permissions).not.toHaveBeenCalled();
    expect(complete).not.toHaveBeenCalled();
    expect(screen.queryByText(/Whisper|Groq/)).toBeNull();
  });
  it('persists completion before entering the catalog', async () => {
    const done = vi.fn(); render(<OnboardingView onComplete={done} />);
    fireEvent.click(screen.getByRole('button', { name: 'Abrir herramientas' }));
    await waitFor(() => expect(done).toHaveBeenCalledTimes(1));
    expect(useSetupStore.getState().isSetupComplete).toBe(true);
    expect(complete).toHaveBeenCalledTimes(1);
  });
  it('keeps onboarding incomplete when saving fails', async () => {
    complete.mockRejectedValue(new Error('No se pudo guardar'));
    render(<OnboardingView />);
    fireEvent.click(screen.getByRole('button', { name: 'Abrir herramientas' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('No se pudo guardar'));
    expect(useSetupStore.getState().isSetupComplete).toBe(false);
  });
  it('reading platform setup does not activate microphone permissions', async () => {
    await useSetupStore.getState().checkStatus();
    expect(permissions).not.toHaveBeenCalled();
    expect(useSetupStore.getState().isSetupComplete).toBe(true);
  });
});
