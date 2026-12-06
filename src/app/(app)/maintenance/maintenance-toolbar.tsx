"use client";

import { useState } from "react";
import { CalendarPlus, Plus, Wrench } from "lucide-react";
import { buttonClass } from "@/components/ui/primitives";
import { Modal } from "@/components/ui/dialog";
import {
  CloseInterventionForm,
  CreatePlanForm,
  ReportFailureForm,
} from "./maintenance-actions";

type Panel = "report" | "close" | "plan" | null;

export function MaintenanceToolbar({
  equipment,
  openInterventions,
  canManage,
}: {
  equipment: { id: string; reference: string; designation: string }[];
  openInterventions: { id: string; label: string }[];
  canManage: boolean;
}) {
  const [panel, setPanel] = useState<Panel>(null);
  const close = () => setPanel(null);

  return (
    <>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setPanel("report")} className={buttonClass("primary")}>
          <Plus size={16} aria-hidden />
          Signaler une panne
        </button>
        {canManage ? (
          <>
            <button type="button" onClick={() => setPanel("close")} className={buttonClass("secondary")}>
              <Wrench size={16} aria-hidden />
              Clôturer
            </button>
            <button type="button" onClick={() => setPanel("plan")} className={buttonClass("secondary")}>
              <CalendarPlus size={16} aria-hidden />
              Plan préventif
            </button>
          </>
        ) : null}
      </div>

      <Modal
        open={panel === "report"}
        onOpenChange={(open) => setPanel(open ? "report" : null)}
        title="Signaler une panne"
        description="Le matériel passe « en panne » et une intervention corrective est ouverte."
      >
        <ReportFailureForm equipment={equipment} onDone={close} />
      </Modal>

      <Modal
        open={panel === "close"}
        onOpenChange={(open) => setPanel(open ? "close" : null)}
        title="Clôturer une intervention"
        description="Un résultat concluant sur une panne remet le matériel à disposition."
      >
        <CloseInterventionForm interventions={openInterventions} onDone={close} />
      </Modal>

      <Modal
        open={panel === "plan"}
        onOpenChange={(open) => setPanel(open ? "plan" : null)}
        title="Planifier un entretien préventif"
        description="La prochaine échéance est calculée à partir de la date du jour."
      >
        <CreatePlanForm equipment={equipment} onDone={close} />
      </Modal>
    </>
  );
}
