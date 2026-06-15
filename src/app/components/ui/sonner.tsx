"use client";

import type { ToasterProps } from "sonner";
import { Toaster as Sonner } from "sonner";

const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner richColors duration={3000} className="toaster group" {...props} />
  );
};

export { Toaster };
