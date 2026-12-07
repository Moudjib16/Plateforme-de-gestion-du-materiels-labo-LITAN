import { collectionHandlers } from "@/lib/referential-routes";

/** LIT-06 : catégories du catalogue. ADMIN seulement (`equipment:write`). */
export const { GET, POST } = collectionHandlers("category");
