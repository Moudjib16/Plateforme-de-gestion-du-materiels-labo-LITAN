"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { buttonClass } from "@/components/ui/primitives";
import { Modal } from "@/components/ui/dialog";
import { CreateUserForm, type RoleOption } from "./user-actions";

export function NewUserDialog({ roles }: { roles: RoleOption[] }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={buttonClass("primary")}>
        <Plus size={16} aria-hidden />
        Nouveau compte
      </button>
      <Modal
        open={open}
        onOpenChange={setOpen}
        title="Nouveau compte"
        description="Le compte est actif dès sa création."
      >
        <CreateUserForm roles={roles} onDone={() => setOpen(false)} />
      </Modal>
    </>
  );
}
