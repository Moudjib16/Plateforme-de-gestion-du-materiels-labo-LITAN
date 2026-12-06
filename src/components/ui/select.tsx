"use client";

import { useState } from "react";
import * as SelectPrimitive from "@radix-ui/react-select";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";

export type SelectOption = { value: string; label: string };

type Props = {
  name: string;
  options: SelectOption[];
  defaultValue?: string;
  placeholder?: string;
  id?: string;
  disabled?: boolean;
  className?: string;
  onChange?: (value: string) => void;
  invalid?: boolean;
  describedBy?: string;
  value?: string;
  onValueChange?: (value: string) => void;
};

export function Select({
  name,
  options,
  defaultValue = "",
  placeholder = "Sélectionner…",
  id,
  disabled,
  className,
  onChange,
  invalid,
  describedBy,
  value,
  onValueChange,
}: Props) {
  const [internal, setInternal] = useState(defaultValue);
  const current = value ?? internal;
  const label = options.find((option) => option.value === current)?.label;

  return (
    <>
      <input type="hidden" name={name} value={current} />
      <SelectPrimitive.Root
        value={current}
        onValueChange={(next) => {
          setInternal(next);
          onChange?.(next);
          onValueChange?.(next);
        }}
        disabled={disabled}
      >
        <SelectPrimitive.Trigger
          id={id}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          className={cn(
            "flex h-11 w-full items-center justify-between gap-2 rounded-md border border-grey bg-white px-3 text-left text-base text-navy focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2 focus-visible:ring-offset-white disabled:cursor-not-allowed disabled:opacity-60 data-[placeholder]:text-grey",
            className,
          )}
        >
          <span className="truncate">{label ?? placeholder}</span>
          <SelectPrimitive.Icon>
            <ChevronDown size={16} aria-hidden className="text-grey" />
          </SelectPrimitive.Icon>
        </SelectPrimitive.Trigger>
        <SelectPrimitive.Portal>
          <SelectPrimitive.Content
            position="popper"
            sideOffset={6}
            className="z-50 max-h-72 w-[var(--radix-select-trigger-width)] overflow-hidden rounded-lg border border-line bg-white shadow-lg"
          >
            <SelectPrimitive.Viewport className="p-1">
              {options.map((option) => (
                <SelectPrimitive.Item
                  key={option.value}
                  value={option.value}
                  className="flex cursor-pointer select-none items-center justify-between rounded-md px-3 py-2 text-sm text-navy outline-hidden data-[highlighted]:bg-surface data-[state=checked]:text-orange"
                >
                  <SelectPrimitive.ItemText>{option.label}</SelectPrimitive.ItemText>
                  <SelectPrimitive.ItemIndicator>
                    <Check size={14} aria-hidden />
                  </SelectPrimitive.ItemIndicator>
                </SelectPrimitive.Item>
              ))}
            </SelectPrimitive.Viewport>
          </SelectPrimitive.Content>
        </SelectPrimitive.Portal>
      </SelectPrimitive.Root>
    </>
  );
}
