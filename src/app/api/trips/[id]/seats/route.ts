import { NextRequest, NextResponse } from "next/server";
import { buildSeatMap, readDbRaw, releaseExpiredHolds, withDbLock, writeDbRaw } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const result = await withDbLock(async () => {
    const db = await readDbRaw();
    const changed = releaseExpiredHolds(db);
    if (changed) await writeDbRaw(db);

    const trip = db.trips.find((t) => t.id === id);
    if (!trip) return null;
    const vehicle = db.vehicles.find((v) => v.id === trip.vehicleId);
    const route = db.routes.find((r) => r.id === trip.routeId);
    if (!vehicle || !route) return null;

    const seats = buildSeatMap(trip, vehicle, db);
    return {
      trip,
      vehicle,
      route,
      seats,
      serverTime: new Date().toISOString(),
    };
  });

  if (!result) {
    return NextResponse.json({ error: "Không tìm thấy chuyến xe" }, { status: 404 });
  }
  return NextResponse.json(result);
}
