"use client";

import { useState } from "react";
import { Modal } from "@/components/ui/dialog";
import { buttonClass } from "@/components/ui/primitives";

type Props = {
  label: string;
  title: string;
  description?: string;
  confirmLabel?: string;
  variant?: "primary" | "secondary" | "danger";
  disabled?: boolean;
  onConfirm: () => void | Promise<void>;
  className?: string;
};

export function ConfirmButton({
  label,
  title,
  description,
  confirmLabel = "Confirmer",
  variant = "secondary",
  disabled,
  onConfirm,
  className,
}: Props) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);

  async function confirm() {
    setPending(true);
    try {
      await onConfirm();
      setOpen(false);
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} disabled={disabled} className={buttonClass(variant, className)}>
        {label}
      </button>
      <Modal open={open} onOpenChange={setOpen} title={title} description={description}>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => setOpen(false)} className={buttonClass("secondary")}>
            Annuler
          </button>
          <button
            type="button"
            onClick={confirm}
            disabled={pending}
            className={buttonClass(variant === "danger" ? "danger" : "primary")}
          >
            {pending ? "…" : confirmLabel}
          </button>
        </div>
      </Modal>
    </>
  );
}
