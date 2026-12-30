import { NextRequest, NextResponse } from "next/server";
import {
  buildSeatMap,
  generateBookingCode,
  readDbRaw,
  releaseExpiredHolds,
  withDbLock,
  writeDbRaw,
} from "@/lib/db";
import {
  addMinutesToTime,
  calculateDeposit,
  calculateSegmentPrice,
} from "@/lib/format";
import type { Booking, BookingSource, BookingStatus } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const query = (req.nextUrl.searchParams.get("q") || "").trim().toLowerCase();
  const data = await withDbLock(async () => {
    const db = await readDbRaw();
    const changed = releaseExpiredHolds(db);
    if (changed) await writeDbRaw(db);

    const matched = query
      ? db.bookings.filter(
          (b) =>
            b.code.toLowerCase().includes(query) ||
            b.customerPhone.replace(/\s+/g, "").includes(query.replace(/\s+/g, ""))
        )
      : db.bookings;

    return matched
      .map((b) => {
        const trip = db.trips.find((t) => t.id === b.tripId);
        const route = trip ? db.routes.find((r) => r.id === trip.routeId) : null;
        const vehicle = trip ? db.vehicles.find((v) => v.id === trip.vehicleId) : null;
        return {
          ...b,
          trip,
          route,
          vehicle,
        };
      })
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  });

  return NextResponse.json({ bookings: data });
}

interface CreateBookingBody {
  tripId: string;
  seats: string[];
  customerName: string;
  customerPhone: string;
  pickupStopId: string;
  dropoffStopId: string;
  source?: BookingSource;
  status?: BookingStatus;
  paymentMode?: "deposit" | "full";
  note?: string;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as CreateBookingBody;
    const seats = Array.from(new Set((body.seats || []).filter(Boolean)));
    if (!body.tripId || seats.length === 0) {
      return NextResponse.json(
        { error: "Vui lòng chọn ít nhất 1 ghế." },
        { status: 400 }
      );
    }
    if (!body.customerName?.trim() || !body.customerPhone?.trim()) {
      return NextResponse.json(
        { error: "Vui lòng nhập đầy đủ họ tên và số điện thoại." },
        { status: 400 }
      );
    }

    const result = await withDbLock(async () => {
      const db = await readDbRaw();
      releaseExpiredHolds(db);

      const trip = db.trips.find((t) => t.id === body.tripId);
      if (!trip) {
        return { status: 404, error: "Không tìm thấy chuyến xe." };
      }
      const vehicle = db.vehicles.find((v) => v.id === trip.vehicleId);
      const route = db.routes.find((r) => r.id === trip.routeId);
      if (!vehicle || !route) {
        return { status: 404, error: "Dữ liệu xe hoặc tuyến không hợp lệ." };
      }

      // Check every requested seat atomically inside the mutex lock
      const seatMap = buildSeatMap(trip, vehicle, db);
      const conflicts: string[] = [];
      for (const code of seats) {
        const seat = seatMap.find((s) => s.code === code);
        if (!seat || seat.state !== "available") {
          conflicts.push(code);
        }
      }
      if (conflicts.length > 0) {
        return {
          status: 409,
          error: `Ghế ${conflicts.join(", ")} vừa có người chọn hoặc đã bị khóa. Vui lòng chọn ghế khác.`,
          conflicts,
        };
      }

      const pickup =
        route.stops.find((s) => s.id === body.pickupStopId) || route.stops[0];
      const dropoff =
        route.stops.find((s) => s.id === body.dropoffStopId) ||
        route.stops[route.stops.length - 1];

      const pricePerSeat =
        pickup && dropoff
          ? calculateSegmentPrice(route, pickup, dropoff)
          : route.basePrice;
      const totalPrice = pricePerSeat * seats.length;
      const depositAmount =
        body.paymentMode === "full"
          ? totalPrice
          : calculateDeposit(totalPrice, seats.length, db.settings);

      const source: BookingSource = body.source === "hotline" ? "hotline" : "online";
      const status: BookingStatus =
        source === "hotline" && body.status ? body.status : "pending_deposit";

      let paidAmount = 0;
      let holdExpiresAt: string | null = null;
      if (status === "pending_deposit") {
        const expires = new Date();
        expires.setMinutes(expires.getMinutes() + (db.settings.holdMinutes || 7));
        holdExpiresAt = expires.toISOString();
      } else if (status === "deposited") {
        paidAmount = depositAmount;
      } else if (status === "paid" || status === "checked_in") {
        paidAmount = totalPrice;
      }

      const eta = dropoff
        ? addMinutesToTime(trip.departureDate, trip.departureTime, dropoff.offsetMinutes)
        : trip.departureTime;

      const nowIso = new Date().toISOString();
      const booking: Booking = {
        id: `bk-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        code: generateBookingCode(),
        tripId: trip.id,
        seats,
        customerName: body.customerName.trim(),
        customerPhone: body.customerPhone.trim(),
        pickupStopId: pickup?.id || "",
        dropoffStopId: dropoff?.id || "",
        pickupStopName: pickup?.name || route.origin,
        dropoffStopName: dropoff?.name || route.destination,
        estimatedArrivalTime: eta,
        totalPrice,
        depositAmount,
        paidAmount,
        source,
        status,
        holdExpiresAt,
        note: (body.note || "").trim(),
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      db.bookings.push(booking);
      await writeDbRaw(db);
      return { status: 201, booking };
    });

    if ("error" in result) {
      return NextResponse.json(
        { error: result.error, conflicts: result.conflicts },
        { status: result.status }
      );
    }
    return NextResponse.json({ booking: result.booking }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi đặt vé" },
      { status: 400 }
    );
  }
}
