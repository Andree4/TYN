import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import React from 'react';
import {
  Button,
  StatusPill,
  Breadcrumbs,
  NavTabs,
  WaveformMeter,
  ProcessSelector,
  Card,
  ToastProvider,
  useToast
} from '../src/platform/renderer/components/ui/index';

describe('Reusable UI Components Suite (Obsidian Design System)', () => {
  describe('Button Component', () => {
    it('renders button with children and variant styles', () => {
      render(<Button variant="primary">Guardar</Button>);
      const btn = screen.getByRole('button', { name: /Guardar/i });
      expect(btn).toBeDefined();
      expect(btn.className).toContain('bg-[#34D399]');
    });

    it('handles click events when not disabled', () => {
      const onClick = vi.fn();
      render(<Button onClick={onClick}>Acción</Button>);
      fireEvent.click(screen.getByRole('button', { name: /Acción/i }));
      expect(onClick).toHaveBeenCalledTimes(1);
    });

    it('disables button and shows spinner when isLoading is true', () => {
      const onClick = vi.fn();
      render(<Button isLoading={true} onClick={onClick}>Cargando</Button>);
      const btn = screen.getByRole('button') as HTMLButtonElement;
      expect(btn.disabled).toBe(true);
      fireEvent.click(btn);
      expect(onClick).not.toHaveBeenCalled();
    });
  });

  describe('StatusPill Component', () => {
    it('renders with correct variant colors and label', () => {
      const { rerender } = render(<StatusPill variant="ready" label="Listo" />);
      expect(screen.getByText('Listo')).toBeDefined();

      rerender(<StatusPill variant="busy" label="Procesando" />);
      expect(screen.getByText('Procesando')).toBeDefined();

      rerender(<StatusPill variant="error" label="Fallo" />);
      expect(screen.getByText('Fallo')).toBeDefined();
    });
  });

  describe('Breadcrumbs Component', () => {
    it('renders breadcrumbs and triggers onClick on interactive items', () => {
      const onHubClick = vi.fn();
      render(
        <Breadcrumbs
          items={[
            { label: 'TYN • Workspace', onClick: onHubClick },
            { label: 'AI Transcriptor', onClick: vi.fn() },
            { label: 'Grabador Dual' }
          ]}
        />
      );

      expect(screen.getByText('Grabador Dual')).toBeDefined();
      const hubBtn = screen.getByText('TYN • Workspace');
      fireEvent.click(hubBtn);
      expect(onHubClick).toHaveBeenCalledTimes(1);
    });
  });

  describe('NavTabs Component', () => {
    it('renders tabs and triggers onChange with tab id', () => {
      const onChange = vi.fn();
      const tabs = [
        { id: 'tab1', label: 'General' },
        { id: 'tab2', label: 'Avanzado', badge: 'Pro' }
      ];

      render(<NavTabs tabs={tabs} activeTab="tab1" onChange={onChange} />);
      expect(screen.getByText('General')).toBeDefined();
      expect(screen.getByText('Pro')).toBeDefined();

      fireEvent.click(screen.getByText('Avanzado'));
      expect(onChange).toHaveBeenCalledWith('tab2');
    });
  });

  describe('WaveformMeter Component', () => {
    it('renders audio bars corresponding to normalized level', () => {
      render(<WaveformMeter level={0.5} barCount={16} label="MIC TEST" />);
      expect(screen.getByText('MIC TEST')).toBeDefined();
      const meter = screen.getByTestId('waveform-meter');
      expect(meter).toBeDefined();

      // Half of the bars (8 of 16) should have active background class
      const bar0 = screen.getByTestId('waveform-bar-0');
      expect(bar0.className).toContain('bg-[#34D399]');
    });
  });

  describe('ProcessSelector Component', () => {
    it('renders processes list and handles selection and refresh', () => {
      const onSelect = vi.fn();
      const onRefresh = vi.fn();
      const processes = [
        { pid: 1001, displayName: 'Google Chrome' },
        { pid: 2002, displayName: 'Zoom Meetings' }
      ];

      render(
        <ProcessSelector
          processes={processes}
          selectedPid={1001}
          onSelect={onSelect}
          onRefresh={onRefresh}
        />
      );

      expect(screen.getByText(/Google Chrome/i)).toBeDefined();
      expect(screen.getByText(/Zoom Meetings/i)).toBeDefined();

      const select = screen.getByRole('combobox');
      fireEvent.change(select, { target: { value: '2002' } });
      expect(onSelect).toHaveBeenCalledWith(processes[1]);

      const refreshBtn = screen.getByTitle('Actualizar lista de aplicaciones activas');
      fireEvent.click(refreshBtn);
      expect(onRefresh).toHaveBeenCalledTimes(1);
    });
  });

  describe('Card Component', () => {
    it('renders card with level styling and selected border', () => {
      render(
        <Card level={2} selected={true} data-testid="test-card">
          <span>Contenido</span>
        </Card>
      );
      const card = screen.getByTestId('test-card');
      expect(card.className).toContain('bg-[#19221F]');
      expect(card.className).toContain('!border-[#34D399]');
    });
  });

  describe('Toast Component & Hook', () => {
    it('renders toast notification upon trigger', () => {
      const TestComponent = () => {
        const { toast } = useToast();
        return (
          <button onClick={() => toast.success('Operación completada')}>
            Disparar Toast
          </button>
        );
      };

      render(
        <ToastProvider>
          <TestComponent />
        </ToastProvider>
      );

      fireEvent.click(screen.getByText('Disparar Toast'));
      expect(screen.getByText('Operación completada')).toBeDefined();
    });
  });
});
