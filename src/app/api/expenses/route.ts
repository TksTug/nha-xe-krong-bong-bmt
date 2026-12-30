import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { readDbRaw, withDbLock, writeDbRaw } from "@/lib/db";
import { todayISO } from "@/lib/format";
import type { Expense } from "@/lib/types";

export async function POST(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Cần đăng nhập quản trị." }, { status: 401 });
  }
  try {
    const body = (await req.json()) as Partial<Expense>;
    const saved = await withDbLock(async () => {
      const db = await readDbRaw();
      if (!Array.isArray(db.expenses)) db.expenses = [];
      const id = body.id || `exp-${Date.now()}`;
      const category = body.category || "fuel_charge";
      const labelMap: Record<Expense["category"], string> = {
        fuel_charge: "Sạc điện / Xăng dầu",
        driver_salary: "Lương tài xế / phụ xe",
        toll_station: "Phí bến bãi / Cầu đường",
        other: "Chi phí khác",
      };
      const expense: Expense = {
        id,
        tripId: body.tripId || "",
        category,
        categoryLabel: labelMap[category] || "Chi phí khác",
        amount: Number(body.amount || 0),
        note: body.note || "",
        date: body.date || todayISO(),
        createdAt: new Date().toISOString(),
      };
      db.expenses.push(expense);
      await writeDbRaw(db);
      return expense;
    });
    return NextResponse.json({ expense: saved });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi lưu chi phí" },
      { status: 400 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Cần đăng nhập quản trị." }, { status: 401 });
  }
  const id = req.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Thiếu id" }, { status: 400 });
  await withDbLock(async () => {
    const db = await readDbRaw();
    db.expenses = (db.expenses || []).filter((e) => e.id !== id);
    await writeDbRaw(db);
  });
  return NextResponse.json({ ok: true });
}
