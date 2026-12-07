import { itemHandlers } from "@/lib/referential-routes";

/** LIT-06 : renommer, archiver ou supprimer un fournisseur libre. */
export const { PATCH, DELETE } = itemHandlers("supplier");
