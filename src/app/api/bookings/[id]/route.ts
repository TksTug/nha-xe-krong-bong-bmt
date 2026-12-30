import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { buildSeatMap, readDbRaw, releaseExpiredHolds, withDbLock, writeDbRaw } from "@/lib/db";
import type { BookingStatus } from "@/lib/types";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  try {
    const body = (await req.json()) as {
      action?: "confirm_deposit" | "mark_paid" | "check_in" | "cancel" | "change_seat";
      status?: BookingStatus;
      newSeats?: string[];
      note?: string;
    };

    // Allow confirm_deposit for the demo VietQR confirmation flow;
    // protect all other management mutations with Admin session auth.
    if (body.action !== "confirm_deposit" && !(await isAdminAuthenticated())) {
      return NextResponse.json({ error: "Cần đăng nhập quản trị." }, { status: 401 });
    }

    const result = await withDbLock(async () => {
      const db = await readDbRaw();
      releaseExpiredHolds(db);

      const booking = db.bookings.find((b) => b.id === id);
      if (!booking) return { status: 404, error: "Không tìm thấy đơn đặt vé." };

      if (body.action === "confirm_deposit") {
        booking.status = "deposited";
        booking.paidAmount = Math.max(booking.paidAmount, booking.depositAmount);
        booking.holdExpiresAt = null;
      } else if (body.action === "mark_paid") {
        booking.status = "paid";
        booking.paidAmount = booking.totalPrice;
        booking.holdExpiresAt = null;
      } else if (body.action === "check_in") {
        booking.status = "checked_in";
        booking.paidAmount = booking.totalPrice;
        booking.holdExpiresAt = null;
      } else if (body.action === "cancel") {
        booking.status = "cancelled";
        booking.holdExpiresAt = null;
      } else if (body.action === "change_seat" && Array.isArray(body.newSeats) && body.newSeats.length > 0) {
        const trip = db.trips.find((t) => t.id === booking.tripId);
        const vehicle = trip ? db.vehicles.find((v) => v.id === trip.vehicleId) : null;
        if (trip && vehicle) {
          const seatMap = buildSeatMap(trip, vehicle, db);
          for (const s of body.newSeats) {
            const info = seatMap.find((x) => x.code === s);
            if (!info || (info.state !== "available" && info.bookingId !== booking.id)) {
              return { status: 409, error: `Ghế ${s} hiện không trống.` };
            }
          }
          booking.seats = body.newSeats;
        }
      } else if (body.status) {
        booking.status = body.status;
        if (body.status === "deposited") {
          booking.paidAmount = Math.max(booking.paidAmount, booking.depositAmount);
          booking.holdExpiresAt = null;
        } else if (body.status === "paid" || body.status === "checked_in") {
          booking.paidAmount = booking.totalPrice;
          booking.holdExpiresAt = null;
        } else if (body.status === "cancelled") {
          booking.holdExpiresAt = null;
        }
      }

      if (typeof body.note === "string") {
        booking.note = body.note;
      }
      booking.updatedAt = new Date().toISOString();
      await writeDbRaw(db);
      return { status: 200, booking };
    });

    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json({ booking: result.booking });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi cập nhật vé" },
      { status: 400 }
    );
  }
}
