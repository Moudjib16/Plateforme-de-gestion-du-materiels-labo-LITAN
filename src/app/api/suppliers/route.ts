import { collectionHandlers } from "@/lib/referential-routes";

/** LIT-06 : fournisseurs du matériel. */
export const { GET, POST } = collectionHandlers("supplier");
