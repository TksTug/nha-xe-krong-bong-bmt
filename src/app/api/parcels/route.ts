import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { generateBookingCode, readDbRaw, withDbLock, writeDbRaw } from "@/lib/db";
import type { Parcel } from "@/lib/types";

export async function POST(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Cần đăng nhập quản trị." }, { status: 401 });
  }
  try {
    const body = (await req.json()) as Partial<Parcel>;
    const saved = await withDbLock(async () => {
      const db = await readDbRaw();
      if (!Array.isArray(db.parcels)) db.parcels = [];
      const id = body.id || `pcl-${Date.now()}`;
      const existing = db.parcels.find((p) => p.id === id);
      const parcel: Parcel = {
        id,
        code: existing?.code || `HG${generateBookingCode().slice(2)}`,
        tripId: body.tripId || existing?.tripId || "",
        senderName: body.senderName || existing?.senderName || "",
        senderPhone: body.senderPhone || existing?.senderPhone || "",
        receiverName: body.receiverName || existing?.receiverName || "",
        receiverPhone: body.receiverPhone || existing?.receiverPhone || "",
        description: body.description || existing?.description || "",
        fee: Number(body.fee ?? existing?.fee ?? 0),
        paidBy: body.paidBy || existing?.paidBy || "receiver",
        isPaid: body.isPaid ?? existing?.isPaid ?? false,
        status: body.status || existing?.status || "received",
        createdAt: existing?.createdAt || new Date().toISOString(),
      };
      const idx = db.parcels.findIndex((p) => p.id === id);
      if (idx >= 0) db.parcels[idx] = parcel;
      else db.parcels.push(parcel);
      await writeDbRaw(db);
      return parcel;
    });
    return NextResponse.json({ parcel: saved });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi lưu bưu kiện" },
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
    db.parcels = (db.parcels || []).filter((p) => p.id !== id);
    await writeDbRaw(db);
  });
  return NextResponse.json({ ok: true });
}
