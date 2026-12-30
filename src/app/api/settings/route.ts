import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { readDbRaw, withDbLock, writeDbRaw } from "@/lib/db";
import type { CompanySettings } from "@/lib/types";

export async function PUT(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Cần đăng nhập quản trị." }, { status: 401 });
  }
  try {
    const patch = (await req.json()) as Partial<CompanySettings>;
    const updated = await withDbLock(async () => {
      const db = await readDbRaw();
      db.settings = { ...db.settings, ...patch };
      await writeDbRaw(db);
      return db.settings;
    });
    return NextResponse.json({ settings: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Không thể lưu cài đặt" },
      { status: 400 }
    );
  }
}
