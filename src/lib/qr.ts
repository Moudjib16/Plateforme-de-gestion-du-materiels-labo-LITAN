import { toString as qrCodeToString } from "qrcode";

/** URL de la fiche matériel, encodée pour être lue par un scan de QR. */
export function equipmentFicheUrl(
  id: string,
  base = process.env.AUTH_URL || "http://localhost:3000",
): string {
  const root = (base || "http://localhost:3000").replace(/\/+$/, "");
  return `${root}/materiel/${encodeURIComponent(id)}`;
}

/** Génère le QR code SVG de l'URL, côté serveur. */
export async function equipmentQrSvg(url: string): Promise<string> {
  return qrCodeToString(url, {
    type: "svg",
    errorCorrectionLevel: "M",
    margin: 1,
    width: 256,
  });
}
