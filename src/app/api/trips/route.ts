import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { readDbRaw, withDbLock, writeDbRaw } from "@/lib/db";
import type { Trip } from "@/lib/types";

export async function POST(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Cần đăng nhập quản trị." }, { status: 401 });
  }
  try {
    const body = (await req.json()) as Partial<Trip> & { toggleBlockedSeat?: string };
    const saved = await withDbLock(async () => {
      const db = await readDbRaw();

      if (body.id && body.toggleBlockedSeat) {
        const trip = db.trips.find((t) => t.id === body.id);
        if (!trip) throw new Error("Không tìm thấy chuyến xe");
        const seat = body.toggleBlockedSeat;
        if (trip.blockedSeats.includes(seat)) {
          trip.blockedSeats = trip.blockedSeats.filter((s) => s !== seat);
        } else {
          trip.blockedSeats.push(seat);
        }
        await writeDbRaw(db);
        return trip;
      }

      const id = body.id || `trip-${Date.now()}`;
      const existing = db.trips.find((t) => t.id === id);
      const trip: Trip = {
        id,
        routeId: body.routeId || existing?.routeId || "",
        vehicleId: body.vehicleId || existing?.vehicleId || "",
        departureDate: body.departureDate || existing?.departureDate || "",
        departureTime: body.departureTime || existing?.departureTime || "08:00",
        driverName: body.driverName ?? existing?.driverName ?? "",
        assistantName: body.assistantName ?? existing?.assistantName ?? "",
        note: body.note ?? existing?.note ?? "",
        blockedSeats: Array.isArray(body.blockedSeats)
          ? body.blockedSeats
          : existing?.blockedSeats ?? [],
      };

      const idx = db.trips.findIndex((t) => t.id === id);
      if (idx >= 0) db.trips[idx] = trip;
      else db.trips.push(trip);

      await writeDbRaw(db);
      return trip;
    });
    return NextResponse.json({ trip: saved });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi lưu chuyến xe" },
      { status: 400 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Cần đăng nhập quản trị." }, { status: 401 });
  }
  const id = req.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Thiếu id chuyến" }, { status: 400 });

  await withDbLock(async () => {
    const db = await readDbRaw();
    db.trips = db.trips.filter((t) => t.id !== id);
    await writeDbRaw(db);
  });

  return NextResponse.json({ ok: true });
}
