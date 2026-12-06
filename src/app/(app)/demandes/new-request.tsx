"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { buttonClass } from "@/components/ui/primitives";
import { Modal } from "@/components/ui/dialog";
import { RequestForm } from "./request-actions";

export function NewRequestButton() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={buttonClass("primary")}>
        <Plus size={16} aria-hidden />
        Nouvelle demande
      </button>
      <Modal
        open={open}
        onOpenChange={setOpen}
        title="Nouvelle demande"
        description="Décrivez le besoin. Le responsable d'équipe la fera avancer."
      >
        <RequestForm onDone={() => setOpen(false)} />
      </Modal>
    </>
  );
}
