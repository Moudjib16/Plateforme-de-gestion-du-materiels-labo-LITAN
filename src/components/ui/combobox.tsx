"use client";

import { useState } from "react";
import * as Popover from "@radix-ui/react-popover";
import { Command } from "cmdk";
import { Check, ChevronsUpDown } from "lucide-react";
import { cn } from "@/lib/cn";

export type ComboOption = { value: string; label: string; hint?: string };

type Props = {
  name: string;
  options: ComboOption[];
  defaultValue?: string;
  placeholder?: string;
  emptyText?: string;
  id?: string;
  className?: string;
};

export function Combobox({
  name,
  options,
  defaultValue = "",
  placeholder = "Choisir…",
  emptyText = "Aucun résultat.",
  id,
  className,
}: Props) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(defaultValue);
  const selected = options.find((option) => option.value === value);

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <input type="hidden" name={name} value={value} />
      <Popover.Trigger asChild>
        <button
          id={id}
          type="button"
          role="combobox"
          aria-expanded={open}
          className={cn(
            "flex h-11 w-full items-center justify-between gap-2 rounded-md border border-grey bg-white px-3 text-left text-base focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2 focus-visible:ring-offset-white",
            selected ? "text-navy" : "text-grey",
            className,
          )}
        >
          <span className="truncate">
            {selected ? selected.label : placeholder}
          </span>
          <ChevronsUpDown size={16} aria-hidden className="shrink-0 text-grey" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          sideOffset={6}
          align="start"
          className="z-50 w-[var(--radix-popover-trigger-width)] overflow-hidden rounded-lg border border-line bg-white shadow-lg"
        >
          <Command shouldFilter>
            <div className="border-b border-line p-2">
              <Command.Input
                placeholder="Rechercher…"
                className="h-9 w-full rounded-md border border-line px-3 text-sm text-navy outline-hidden focus-visible:border-orange"
              />
            </div>
            <Command.List className="max-h-64 overflow-y-auto p-1">
              <Command.Empty className="px-3 py-4 text-sm text-grey">{emptyText}</Command.Empty>
              {options.map((option) => (
                <Command.Item
                  key={option.value}
                  value={`${option.label} ${option.hint ?? ""}`}
                  onSelect={() => {
                    setValue(option.value);
                    setOpen(false);
                  }}
                  className="flex cursor-pointer items-center justify-between gap-2 rounded-md px-3 py-2 text-sm text-navy data-[selected=true]:bg-surface"
                >
                  <span className="truncate">
                    {option.label}
                    {option.hint ? <span className="ml-2 text-xs text-grey">{option.hint}</span> : null}
                  </span>
                  {value === option.value ? <Check size={14} aria-hidden className="text-orange" /> : null}
                </Command.Item>
              ))}
            </Command.List>
          </Command>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
