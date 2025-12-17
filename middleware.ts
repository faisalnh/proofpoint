import { NextResponse } from "next/server";
import { auth } from "@/auth";

export default auth((req) => {
  const { pathname, origin } = req.nextUrl;
  if (!req.auth && pathname.startsWith("/dashboard")) {
    const signInUrl = new URL("/sign-in", origin);
    return NextResponse.redirect(signInUrl);
  }
  return NextResponse.next();
});

export const config = {
  matcher: ["/dashboard/:path*"],
};
