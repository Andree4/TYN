import React from "react";
import { ChevronRight } from "lucide-react";

export interface BreadcrumbItem {
  label: string;
  onClick?: () => void;
  icon?: React.ReactNode;
}

export interface BreadcrumbsProps {
  items: BreadcrumbItem[];
  className?: string;
}

export const Breadcrumbs: React.FC<BreadcrumbsProps> = ({
  items,
  className = "",
}) => {
  if (!items || items.length === 0) return null;

  return (
    <nav
      aria-label="Migas de pan"
      className={`inline-flex items-center gap-1.5 text-xs select-none ${className}`}
    >
      {items.map((item, index) => {
        const isLast = index === items.length - 1;

        return (
          <React.Fragment key={index}>
            {index > 0 && (
              <ChevronRight
                className="w-3.5 h-3.5 text-[#566560] shrink-0"
                aria-hidden="true"
              />
            )}
            {isLast || !item.onClick ? (
              <span
                className={`inline-flex items-center gap-1.5 font-medium ${
                  isLast ? "text-[#E2E8F0]" : "text-[#889993]"
                }`}
                aria-current={isLast ? "page" : undefined}
              >
                {item.icon && <span className="shrink-0">{item.icon}</span>}
                <span>{item.label}</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={item.onClick}
                className="inline-flex items-center gap-1.5 text-[#889993] hover:text-[#E2E8F0] transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-[#34D399] rounded px-1 -mx-1"
              >
                {item.icon && <span className="shrink-0">{item.icon}</span>}
                <span>{item.label}</span>
              </button>
            )}
          </React.Fragment>
        );
      })}
    </nav>
  );
};
