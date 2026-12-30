import { NextRequest, NextResponse } from "next/server";
import { ADMIN_COOKIE_NAME, getAdminPassword, signSessionToken } from "@/lib/auth";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { password?: string };
    if (!body.password || body.password !== getAdminPassword()) {
      return NextResponse.json(
        { error: "Mật khẩu quản trị không đúng." },
        { status: 401 }
      );
    }

    const token = signSessionToken();
    const res = NextResponse.json({ ok: true });
    res.cookies.set(ADMIN_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7, // 7 days
    });
    return res;
  } catch {
    return NextResponse.json({ error: "Yêu cầu không hợp lệ." }, { status: 400 });
  }
}
