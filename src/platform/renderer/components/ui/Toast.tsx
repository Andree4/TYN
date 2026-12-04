import React, { createContext, useContext, useState, useCallback } from "react";
import { CheckCircle2, AlertCircle, Info, XCircle, X } from "lucide-react";

export type ToastType = "success" | "info" | "warning" | "error";

export interface ToastItem {
  id: string;
  message: string;
  type: ToastType;
  duration?: number;
}

interface ToastContextType {
  toast: {
    success: (message: string, duration?: number) => void;
    info: (message: string, duration?: number) => void;
    warning: (message: string, duration?: number) => void;
    error: (message: string, duration?: number) => void;
  };
  removeToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

const typeStyles: Record<
  ToastType,
  { border: string; text: string; icon: React.ReactNode }
> = {
  success: {
    border: "border-[#34D399]/40",
    text: "text-[#34D399]",
    icon: <CheckCircle2 className="w-4 h-4 text-[#34D399] shrink-0" />,
  },
  info: {
    border: "border-[#1F2C28]",
    text: "text-[#E2E8F0]",
    icon: <Info className="w-4 h-4 text-[#889993] shrink-0" />,
  },
  warning: {
    border: "border-[#F59E0B]/40",
    text: "text-[#F59E0B]",
    icon: <AlertCircle className="w-4 h-4 text-[#F59E0B] shrink-0" />,
  },
  error: {
    border: "border-[#FB7185]/40",
    text: "text-[#FB7185]",
    icon: <XCircle className="w-4 h-4 text-[#FB7185] shrink-0" />,
  },
};

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    (message: string, type: ToastType, duration = 3500) => {
      const id = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
      setToasts((prev) => [...prev, { id, message, type, duration }]);

      if (duration > 0) {
        setTimeout(() => {
          removeToast(id);
        }, duration);
      }
    },
    [removeToast],
  );

  const toastMethods = {
    success: (msg: string, dur?: number) => addToast(msg, "success", dur),
    info: (msg: string, dur?: number) => addToast(msg, "info", dur),
    warning: (msg: string, dur?: number) => addToast(msg, "warning", dur),
    error: (msg: string, dur?: number) => addToast(msg, "error", dur),
  };

  return (
    <ToastContext.Provider value={{ toast: toastMethods, removeToast }}>
      {children}
      <div
        className="fixed bottom-6 right-6 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none select-none"
        aria-live="polite"
      >
        {toasts.map((t) => {
          const style = typeStyles[t.type];
          return (
            <div
              key={t.id}
              role="status"
              className={`flex items-center gap-2.5 p-3 rounded-lg bg-[#19221F] border ${style.border} pointer-events-auto shadow-2xl transition-all animate-in fade-in slide-in-from-bottom-2`}
            >
              {style.icon}
              <span className={`text-xs font-medium flex-1 ${style.text}`}>
                {t.message}
              </span>
              <button
                type="button"
                onClick={() => removeToast(t.id)}
                className="p-1 text-[#566560] hover:text-[#E2E8F0] transition-colors rounded outline-none"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
};

export function useToast(): ToastContextType {
  const context = useContext(ToastContext);
  if (!context) {
    // Graceful fallback for components used outside ToastProvider
    return {
      toast: {
        success: (msg: string) => console.log("[Toast Success]:", msg),
        info: (msg: string) => console.log("[Toast Info]:", msg),
        warning: (msg: string) => console.warn("[Toast Warning]:", msg),
        error: (msg: string) => console.error("[Toast Error]:", msg),
      },
      removeToast: () => {},
    };
  }
  return context;
}
