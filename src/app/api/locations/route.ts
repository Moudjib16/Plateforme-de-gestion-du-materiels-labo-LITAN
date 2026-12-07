import { collectionHandlers } from "@/lib/referential-routes";

/** LIT-06 : emplacements du matériel et des composants. */
export const { GET, POST } = collectionHandlers("location");
