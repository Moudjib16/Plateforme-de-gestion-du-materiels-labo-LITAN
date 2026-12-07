import { itemHandlers } from "@/lib/referential-routes";

/** LIT-06 : renommer, archiver ou supprimer une catégorie libre. */
export const { PATCH, DELETE } = itemHandlers("category");
