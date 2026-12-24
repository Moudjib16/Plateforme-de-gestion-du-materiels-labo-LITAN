import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { ApiError } from "@/lib/errors";
import { getI18n } from "@/lib/i18n/server";
import { can } from "@/lib/rbac";
import { getEquipment } from "@/lib/services/equipment";
import { equipmentFicheUrl, equipmentQrSvg } from "@/lib/qr";
import { PrintButton } from "./print-button";

/** LIT-20 : étiquette imprimable (QR, désignation, référence) ; le QR ouvre la fiche. */
export default async function EquipmentLabelPage(props: PageProps<"/etiquette/[id]">) {
  const { id } = await props.params;
  const session = await auth();
  const { messages } = await getI18n();
  const { app, equipmentLabel } = messages;
  if (!session) redirect(`/login?callbackUrl=${encodeURIComponent(`/etiquette/${id}`)}`);

  if (!can(session.user.role, "equipment:qr")) {
    return (
      <main className="mx-auto flex min-h-svh max-w-xl items-center justify-center px-4 py-10">
        <div
          role="alert"
          className="w-full rounded-md border-l-4 border-orange bg-orange/10 p-4 text-navy"
        >
          <p className="font-semibold">{app.accessDenied}</p>
          <p className="mt-1">{app.accessDeniedText}</p>
        </div>
      </main>
    );
  }

  const equipment = await getEquipment(id).catch((error: unknown) => {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  });

  const ficheUrl = equipmentFicheUrl(equipment.id);
  const qrSvg = await equipmentQrSvg(ficheUrl);

  return (
    <main
      aria-label={equipmentLabel.title}
      className="mx-auto flex min-h-svh w-full max-w-xl flex-col items-center justify-center gap-6 bg-surface px-4 py-10 print:block print:min-h-0 print:max-w-none print:bg-white print:p-0"
    >
      <div className="text-center print:hidden">
        <p className="border-l-2 border-orange pl-2 text-sm font-medium uppercase tracking-wide text-navy">
          {equipmentLabel.eyebrow}
        </p>
        <h1 className="mt-1 text-2xl font-semibold text-navy">{equipmentLabel.title}</h1>
      </div>

      <section
        aria-label={equipmentLabel.labelTitle}
        className="w-full rounded-xl border border-line bg-white p-6 text-center print:w-auto print:rounded-none print:border-0 print:p-0"
      >
        <div
          role="img"
          aria-label={equipmentLabel.qrAria(equipment.reference)}
          className="mx-auto h-48 w-48 [&_svg]:h-full [&_svg]:w-full print:h-40 print:w-40"
          dangerouslySetInnerHTML={{ __html: qrSvg }}
        />
        <h2 className="mt-4 text-xl font-semibold text-navy print:mt-2">
          {equipment.designation}
        </h2>
        <p className="mt-1 font-mono text-sm text-grey print:text-navy">{equipment.reference}</p>
      </section>

      <div className="flex flex-wrap items-center justify-center gap-3 print:hidden">
        <Link
          href={`/materiel/${equipment.id}`}
          className="inline-flex h-11 items-center rounded-md border border-line bg-white px-4 text-base font-medium text-navy transition-colors hover:border-orange focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-navy focus-visible:ring-offset-2"
        >
          {equipmentLabel.back}
        </Link>
        <PrintButton label={equipmentLabel.print} />
      </div>
      <p className="text-center text-xs text-grey print:hidden">{equipmentLabel.hint}</p>
    </main>
  );
}
