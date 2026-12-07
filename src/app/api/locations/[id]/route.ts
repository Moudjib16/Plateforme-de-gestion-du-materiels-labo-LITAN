import { itemHandlers } from "@/lib/referential-routes";

/** LIT-06 : renommer, archiver ou supprimer un emplacement libre. */
export const { PATCH, DELETE } = itemHandlers("location");
