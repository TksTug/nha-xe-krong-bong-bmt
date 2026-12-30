import { NextResponse } from "next/server";
import { buildSeatMap, readDbRaw, releaseExpiredHolds, withDbLock, writeDbRaw } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const data = await withDbLock(async () => {
    const db = await readDbRaw();
    const changed = releaseExpiredHolds(db);
    if (changed) await writeDbRaw(db);

    const tripsWithSeats = db.trips.map((trip) => {
      const vehicle = db.vehicles.find((v) => v.id === trip.vehicleId);
      const seats = vehicle ? buildSeatMap(trip, vehicle, db) : [];
      const availableCount = seats.filter((s) => s.state === "available").length;
      return {
        ...trip,
        totalSeats: seats.length,
        availableSeats: availableCount,
      };
    });

    return {
      settings: db.settings,
      vehicles: db.vehicles,
      routes: db.routes,
      trips: tripsWithSeats,
      bookings: db.bookings,
      parcels: db.parcels || [],
      expenses: db.expenses || [],
    };
  });

  return NextResponse.json(data);
}
