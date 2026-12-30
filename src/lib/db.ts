import { AsyncLocalStorage } from "async_hooks";
import { promises as fs } from "fs";
import path from "path";
import type { Database, SeatInfo, Trip, Vehicle } from "./types";
import { addDaysISO, seatCodeFor, todayISO } from "./format";

const DATA_DIR = path.join(process.cwd(), "data");
const DATA_FILE = path.join(DATA_DIR, "store.json");

interface PgClientLike {
  query: (text: string, values?: unknown[]) => Promise<{ rows: Array<{ data: Database }> }>;
  release: () => void;
}

const pgClientStorage = new AsyncLocalStorage<PgClientLike>();

function hasNetlifyDb(): boolean {
  return Boolean(process.env.NETLIFY_DB_URL);
}

/**
 * In-process async mutex for local JSON fallback.
 */
let mutexQueue: Promise<unknown> = Promise.resolve();

export async function withDbLock<T>(fn: () => Promise<T>): Promise<T> {
  if (hasNetlifyDb()) {
    const { getDatabase } = await import("@netlify/database");
    const db = getDatabase();
    const client = (await db.pool.connect()) as unknown as PgClientLike;
    try {
      await client.query("BEGIN");
      await client.query(
        "CREATE TABLE IF NOT EXISTS app_state (id TEXT PRIMARY KEY, data JSONB NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())"
      );
      // Lock the single state row for update so concurrent seat bookings serialize cleanly
      await client.query("SELECT id FROM app_state WHERE id = 'main' FOR UPDATE");
      const result = await pgClientStorage.run(client, fn);
      await client.query("COMMIT");
      return result;
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  }

  const next = mutexQueue.then(fn, fn);
  mutexQueue = next.catch(() => {});
  return next;
}

function createSeedDatabase(): Database {
  const today = todayISO();
  const tomorrow = addDaysISO(today, 1);

  return {
    settings: {
      name: "Nhà Xe Krông Bông - BMT",
      slogan: "VinFast Limo Green & Limousine 16 chỗ · Đúng giờ · Tận tâm",
      hotlineRoute: "0909 686 868",
      hotlineCharter: "0909 888 686",
      zaloUrl: "https://zalo.me/0909888686",
      facebookUrl: "https://facebook.com",
      address: "Thị trấn Krông Kmar, Huyện Krông Bông, Đắk Lắk",
      workingHours: "05:00 – 21:00 (Tất cả các ngày trong tuần)",
      logoUrl: "",
      heroImageUrl:
        "https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&w=1800&q=85",
      aboutText:
        "Chuyên tuyến cố định Krông Bông – Buôn Ma Thuột (BMT) bằng đội xe điện VinFast Limo Green êm ái và Limousine 16 chỗ rộng rãi. Nhận cọc vé hoặc thanh toán đủ online qua VietQR.",
      depositType: "fixed",
      depositValue: 50000,
      holdMinutes: 7,
      bankCode: "MB",
      bankName: "MB Bank (Ngân hàng Quân Đội)",
      bankAccountNumber: "0909888686",
      bankAccountName: "NHA XE KRONG BONG BMT",
      cancelPolicyText:
        "Quý khách có nhu cầu hủy vé hoặc đổi chuyến đã đặt cọc / thanh toán, vui lòng liên hệ trực tiếp tổng đài để được nhân viên hỗ trợ nhanh nhất.",
    },
    vehicles: [
      {
        id: "veh-vinfast-limogreen",
        name: "VinFast Limo Green (7 chỗ)",
        plateNumber: "47F-008.68",
        type: "limousine",
        typeLabel: "VinFast Limo Green",
        floors: 1,
        rows: 3,
        cols: 3,
        disabledSlots: ["A2", "A5"],
        imageUrl:
          "https://images.unsplash.com/photo-1593941707882-a5bba14938c7?auto=format&fit=crop&w=1200&q=80",
        amenities: ["Xe điện êm ái, không mùi", "Điều hòa mát sâu", "Cổng sạc USB", "Nước suối miễn phí"],
        availableForRoute: true,
        availableForCharter: true,
        charterDescription:
          "Xe điện VinFast Limo Green đời mới, chạy êm không tiếng ồn, rất phù hợp gia đình, công tác và đón tiễn sân bay Buôn Ma Thuột.",
      },
      {
        id: "veh-limo-16",
        name: "Limousine 16 chỗ Cao Cấp",
        plateNumber: "47B-016.99",
        type: "seater",
        typeLabel: "Limousine 16 chỗ",
        floors: 1,
        rows: 4,
        cols: 4,
        disabledSlots: [],
        imageUrl:
          "https://images.unsplash.com/photo-1464219789935-c2d9d9aba644?auto=format&fit=crop&w=1200&q=80",
        amenities: ["Ghế da ngả rộng rãi", "WiFi tốc độ cao", "Khoang hành lý lớn", "Cổng sạc từng ghế"],
        availableForRoute: true,
        availableForCharter: true,
        charterDescription:
          "Limousine 16 chỗ rộng rãi, sạch sẽ, phục vụ tuyến Krông Bông – BMT và nhận hợp đồng du lịch, cưới hỏi, sự kiện.",
      },
    ],
    routes: [
      {
        id: "route-kb-bmt",
        name: "Krông Bông → BMT",
        origin: "Krông Bông",
        destination: "Buôn Ma Thuột (BMT)",
        basePrice: 120000,
        stops: [
          { id: "kb1", name: "TT. Krông Kmar (Krông Bông)", offsetMinutes: 0, priceFromOrigin: 0 },
          { id: "kb2", name: "Ngã ba Hòa Lễ / Khuê Ngọc Điền", offsetMinutes: 20, priceFromOrigin: 50000 },
          { id: "kb3", name: "Hòa Sơn", offsetMinutes: 35, priceFromOrigin: 70000 },
          { id: "kb4", name: "Ngã ba Krông Pắc (QL26)", offsetMinutes: 60, priceFromOrigin: 90000 },
          { id: "kb5", name: "Sân bay Buôn Ma Thuột", offsetMinutes: 80, priceFromOrigin: 110000 },
          { id: "kb6", name: "Trung tâm BMT", offsetMinutes: 95, priceFromOrigin: 120000 },
        ],
      },
      {
        id: "route-bmt-kb",
        name: "BMT → Krông Bông",
        origin: "Buôn Ma Thuột (BMT)",
        destination: "Krông Bông",
        basePrice: 120000,
        stops: [
          { id: "bm1", name: "Trung tâm BMT", offsetMinutes: 0, priceFromOrigin: 0 },
          { id: "bm2", name: "Sân bay Buôn Ma Thuột", offsetMinutes: 15, priceFromOrigin: 40000 },
          { id: "bm3", name: "Ngã ba Krông Pắc (QL26)", offsetMinutes: 35, priceFromOrigin: 70000 },
          { id: "bm4", name: "Hòa Sơn", offsetMinutes: 60, priceFromOrigin: 90000 },
          { id: "bm5", name: "TT. Krông Kmar (Krông Bông)", offsetMinutes: 95, priceFromOrigin: 120000 },
        ],
      },
    ],
    trips: [
      {
        id: "trip-1",
        routeId: "route-kb-bmt",
        vehicleId: "veh-vinfast-limogreen",
        departureDate: today,
        departureTime: "06:30",
        driverName: "Nguyễn Văn Minh",
        assistantName: "",
        note: "Xe điện VinFast Limo Green chạy êm, đón trả tận nơi trung tâm.",
        blockedSeats: [],
      },
      {
        id: "trip-2",
        routeId: "route-kb-bmt",
        vehicleId: "veh-limo-16",
        departureDate: today,
        departureTime: "13:30",
        driverName: "Lê Hoàng Nam",
        assistantName: "Phạm Hùng",
        note: "Limousine 16 chỗ, khoang hành lý rộng.",
        blockedSeats: [],
      },
      {
        id: "trip-3",
        routeId: "route-bmt-kb",
        vehicleId: "veh-vinfast-limogreen",
        departureDate: tomorrow,
        departureTime: "08:00",
        driverName: "Nguyễn Văn Minh",
        assistantName: "",
        note: "Chuyến sáng BMT về Krông Bông.",
        blockedSeats: [],
      },
    ],
    bookings: [
      {
        id: "bk-seed-1",
        code: "KB1024",
        tripId: "trip-1",
        seats: ["A1"],
        customerName: "Trần Thu Hà",
        customerPhone: "0912345678",
        pickupStopId: "kb1",
        dropoffStopId: "kb6",
        pickupStopName: "TT. Krông Kmar (Krông Bông)",
        dropoffStopName: "Trung tâm BMT",
        estimatedArrivalTime: "08:05",
        totalPrice: 120000,
        depositAmount: 50000,
        paidAmount: 50000,
        source: "online",
        status: "deposited",
        holdExpiresAt: null,
        note: "Đón trước chợ Krông Kmar",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      {
        id: "bk-seed-2",
        code: "KB1025",
        tripId: "trip-2",
        seats: ["A1"],
        customerName: "Phạm Gia Huy",
        customerPhone: "0987654321",
        pickupStopId: "kb1",
        dropoffStopId: "kb5",
        pickupStopName: "TT. Krông Kmar (Krông Bông)",
        dropoffStopName: "Sân bay Buôn Ma Thuột",
        estimatedArrivalTime: "14:50",
        totalPrice: 110000,
        depositAmount: 110000,
        paidAmount: 110000,
        source: "online",
        status: "paid",
        holdExpiresAt: null,
        note: "Khách thanh toán đủ online",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ],
  };
}

export async function readDbRaw(): Promise<Database> {
  const pgClient = pgClientStorage.getStore();
  if (pgClient) {
    const res = await pgClient.query(
      "SELECT data FROM app_state WHERE id = 'main'"
    );
    if (res.rows.length > 0 && res.rows[0].data) {
      return res.rows[0].data;
    }
    const seed = createSeedDatabase();
    await writeDbRaw(seed);
    return seed;
  }

  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    const content = await fs.readFile(DATA_FILE, "utf8");
    return JSON.parse(content) as Database;
  } catch {
    const seed = createSeedDatabase();
    await writeDbRaw(seed);
    return seed;
  }
}

export async function writeDbRaw(db: Database): Promise<void> {
  const pgClient = pgClientStorage.getStore();
  if (pgClient) {
    await pgClient.query(
      `INSERT INTO app_state (id, data, updated_at)
       VALUES ('main', $1::jsonb, NOW())
       ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()`,
      [JSON.stringify(db)]
    );
    return;
  }

  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmpFile = `${DATA_FILE}.tmp`;
  await fs.writeFile(tmpFile, JSON.stringify(db, null, 2), "utf8");
  await fs.rename(tmpFile, DATA_FILE);
}

/**
 * Automatically release expired seat holds (pending_deposit past holdExpiresAt).
 * Returns true if any booking was released.
 */
export function releaseExpiredHolds(db: Database): boolean {
  const now = Date.now();
  let changed = false;
  for (const booking of db.bookings) {
    if (
      booking.status === "pending_deposit" &&
      booking.holdExpiresAt &&
      new Date(booking.holdExpiresAt).getTime() <= now
    ) {
      booking.status = "cancelled";
      booking.holdExpiresAt = null;
      booking.updatedAt = new Date().toISOString();
      booking.note = booking.note
        ? `${booking.note} (Tự động hủy do quá hạn giữ chỗ)`
        : "Tự động hủy do quá hạn giữ chỗ";
      changed = true;
    }
  }
  return changed;
}

export function buildSeatMap(
  trip: Trip,
  vehicle: Vehicle,
  db: Database
): SeatInfo[] {
  const now = Date.now();
  const activeBookings = db.bookings.filter((b) => {
    if (b.tripId !== trip.id || b.status === "cancelled") return false;
    if (
      b.status === "pending_deposit" &&
      b.holdExpiresAt &&
      new Date(b.holdExpiresAt).getTime() <= now
    ) {
      return false;
    }
    return true;
  });

  const seats: SeatInfo[] = [];
  for (let floor = 1; floor <= vehicle.floors; floor++) {
    for (let row = 0; row < vehicle.rows; row++) {
      for (let col = 0; col < vehicle.cols; col++) {
        const code = seatCodeFor(floor, row, col, vehicle.cols);
        if (vehicle.disabledSlots.includes(code)) continue;

        if (trip.blockedSeats.includes(code)) {
          seats.push({ code, floor, row, col, state: "blocked" });
          continue;
        }

        const booking = activeBookings.find((b) => b.seats.includes(code));
        if (booking) {
          let state: SeatInfo["state"] = "deposited";
          if (booking.status === "pending_deposit") state = "holding";
          else if (booking.status === "deposited") state = "deposited";
          else if (booking.status === "paid") state = "paid";
          else if (booking.status === "checked_in") state = "checked_in";

          seats.push({
            code,
            floor,
            row,
            col,
            state,
            bookingId: booking.id,
            bookingCode: booking.code,
            customerName: booking.customerName,
            customerPhone: booking.customerPhone,
            holdExpiresAt: booking.holdExpiresAt,
            paidAmount: booking.paidAmount,
            totalPrice: booking.totalPrice,
            source: booking.source,
            dropoffStopName: booking.dropoffStopName,
          });
        } else {
          seats.push({ code, floor, row, col, state: "available" });
        }
      }
    }
  }
  return seats;
}

export function generateBookingCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "NX";
  for (let i = 0; i < 5; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}
