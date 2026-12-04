import React from "react";

export type CardLevel = 1 | 2 | 3;

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  level?: CardLevel;
  hoverable?: boolean;
  selected?: boolean;
}

const levelStyles: Record<CardLevel, string> = {
  1: "bg-[#131A18] border-[#1F2C28]",
  2: "bg-[#19221F] border-[#2D3E39]",
  3: "bg-[#1E2925] border-[#2D3E39]",
};

export const Card: React.FC<CardProps> = ({
  level = 1,
  hoverable = false,
  selected = false,
  className = "",
  children,
  ...props
}) => {
  return (
    <div
      className={`border rounded-lg transition-all ${levelStyles[level]} ${
        selected ? "!border-[#34D399]" : ""
      } ${
        hoverable && !selected
          ? "hover:border-[#2D3E39] hover:bg-[#19221F] cursor-pointer"
          : ""
      } ${className}`}
      {...props}
    >
      {children}
    </div>
  );
};
