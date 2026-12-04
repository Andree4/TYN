import React from "react";

export interface TabItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  badge?: string;
  disabled?: boolean;
}

export interface NavTabsProps {
  tabs: TabItem[];
  activeTab: string;
  onChange: (tabId: string) => void;
  className?: string;
}

export const NavTabs: React.FC<NavTabsProps> = ({
  tabs,
  activeTab,
  onChange,
  className = "",
}) => {
  return (
    <div
      role="tablist"
      className={`inline-flex items-center gap-1 p-1 bg-[#101413] border border-[#1F2C28] rounded-lg select-none ${className}`}
    >
      {tabs.map((tab) => {
        const isActive = tab.id === activeTab;
        return (
          <button
            key={tab.id}
            role="tab"
            aria-selected={isActive}
            disabled={tab.disabled}
            onClick={() => !tab.disabled && onChange(tab.id)}
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium transition-all outline-none focus-visible:ring-1 focus-visible:ring-[#34D399] ${
              tab.disabled
                ? "opacity-40 cursor-not-allowed text-[#566560]"
                : isActive
                  ? "bg-[#19221F] text-[#E2E8F0] border border-[#2D3E39] shadow-none"
                  : "text-[#889993] hover:text-[#E2E8F0] hover:bg-white/[0.03] border border-transparent cursor-pointer"
            }`}
          >
            {tab.icon && <span className="shrink-0">{tab.icon}</span>}
            <span>{tab.label}</span>
            {tab.badge && (
              <span
                className={`text-[10px] font-mono px-1.5 py-0.2 rounded border ${
                  isActive
                    ? "bg-[#34D399]/10 text-[#34D399] border-[#34D399]/30"
                    : "bg-[#181C1B] text-[#566560] border-[#1F2C28]"
                }`}
              >
                {tab.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};
