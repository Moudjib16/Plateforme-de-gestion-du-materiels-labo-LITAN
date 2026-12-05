import { auth } from "@/auth";

// Next 16 : proxy.ts remplace middleware.ts (runtime Node, Prisma OK).
export default auth;

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
