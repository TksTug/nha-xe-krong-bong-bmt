import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { readDbRaw, withDbLock, writeDbRaw } from "@/lib/db";
import type { Vehicle } from "@/lib/types";

export async function POST(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Cần đăng nhập quản trị." }, { status: 401 });
  }
  try {
    const body = (await req.json()) as Partial<Vehicle>;
    const saved = await withDbLock(async () => {
      const db = await readDbRaw();
      const id = body.id || `veh-${Date.now()}`;
      const vehicle: Vehicle = {
        id,
        name: body.name || "Xe mới",
        plateNumber: body.plateNumber || "",
        type: body.type || "seater",
        typeLabel: body.typeLabel || "Ghế ngồi",
        floors: Math.max(1, Math.min(2, Number(body.floors) || 1)),
        rows: Math.max(1, Math.min(12, Number(body.rows) || 4)),
        cols: Math.max(1, Math.min(6, Number(body.cols) || 3)),
        disabledSlots: Array.isArray(body.disabledSlots) ? body.disabledSlots : [],
        imageUrl: body.imageUrl || "",
        amenities: Array.isArray(body.amenities) ? body.amenities : [],
        availableForRoute: body.availableForRoute ?? true,
        availableForCharter: body.availableForCharter ?? true,
        charterDescription: body.charterDescription || "",
      };

      const idx = db.vehicles.findIndex((v) => v.id === id);
      if (idx >= 0) db.vehicles[idx] = vehicle;
      else db.vehicles.push(vehicle);

      await writeDbRaw(db);
      return vehicle;
    });
    return NextResponse.json({ vehicle: saved });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi lưu thông tin xe" },
      { status: 400 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Cần đăng nhập quản trị." }, { status: 401 });
  }
  const id = req.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Thiếu id xe" }, { status: 400 });

  await withDbLock(async () => {
    const db = await readDbRaw();
    db.vehicles = db.vehicles.filter((v) => v.id !== id);
    await writeDbRaw(db);
  });

  return NextResponse.json({ ok: true });
}
