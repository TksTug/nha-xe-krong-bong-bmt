"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  MapPin,
  Phone,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { SeatMap } from "@/components/SeatMap";
import type {
  Booking,
  CompanySettings,
  Route,
  SeatInfo,
  Trip,
  Vehicle,
} from "@/lib/types";
import {
  addMinutesToTime,
  buildVietQrUrl,
  calculateDeposit,
  calculateSegmentPrice,
  formatDateVN,
  formatVND,
} from "@/lib/format";

interface TripItem extends Trip {
  totalSeats: number;
  availableSeats: number;
}

export default function HomePage() {
  const [settings, setSettings] = useState<CompanySettings | null>(null);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [trips, setTrips] = useState<TripItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [filterRouteId, setFilterRouteId] = useState("all");
  const [filterDate, setFilterDate] = useState("");

  // Booking modal state
  const [activeTripId, setActiveTripId] = useState<string | null>(null);
  const [seatData, setSeatData] = useState<{
    trip: Trip;
    vehicle: Vehicle;
    route: Route;
    seats: SeatInfo[];
  } | null>(null);
  const [selectedSeats, setSelectedSeats] = useState<string[]>([]);
  const [pickupStopId, setPickupStopId] = useState("");
  const [dropoffStopId, setDropoffStopId] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [note, setNote] = useState("");
  const [paymentMode, setPaymentMode] = useState<"deposit" | "full">("deposit");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  // Payment (VietQR) step state
  const [pendingBooking, setPendingBooking] = useState<Booking | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);

  const loadStore = useCallback(async () => {
    const res = await fetch("/api/store", { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    setSettings(data.settings);
    setRoutes(data.routes || []);
    setVehicles(data.vehicles || []);
    setTrips(data.trips || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadStore();
  }, [loadStore]);

  const loadTripSeats = useCallback(async (tripId: string) => {
    const res = await fetch(`/api/trips/${tripId}/seats`, { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    setSeatData(data);
    setPickupStopId((prev) => prev || data.route.stops[0]?.id || "");
    setDropoffStopId(
      (prev) => prev || data.route.stops[data.route.stops.length - 1]?.id || ""
    );
    // Remove any locally selected seats that just became unavailable
    setSelectedSeats((prev) =>
      prev.filter((code) => {
        const seat = (data.seats as SeatInfo[]).find((s) => s.code === code);
        return seat && seat.state === "available";
      })
    );
  }, []);

  // Poll seat map every 3s while booking modal is open
  useEffect(() => {
    if (!activeTripId) return;
    loadTripSeats(activeTripId);
    const timer = setInterval(() => loadTripSeats(activeTripId), 3000);
    return () => clearInterval(timer);
  }, [activeTripId, loadTripSeats]);

  // Countdown for hold timer
  useEffect(() => {
    if (!pendingBooking?.holdExpiresAt || pendingBooking.status !== "pending_deposit") {
      setSecondsLeft(0);
      return;
    }
    const tick = () => {
      const diff = Math.max(
        0,
        Math.floor(
          (new Date(pendingBooking.holdExpiresAt!).getTime() - Date.now()) / 1000
        )
      );
      setSecondsLeft(diff);
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [pendingBooking]);

  const filteredTrips = useMemo(() => {
    return trips.filter((t) => {
      if (filterRouteId !== "all" && t.routeId !== filterRouteId) return false;
      if (filterDate && t.departureDate !== filterDate) return false;
      return true;
    });
  }, [trips, filterRouteId, filterDate]);

  const openTrip = (tripId: string) => {
    setActiveTripId(tripId);
    setSeatData(null);
    setSelectedSeats([]);
    setPickupStopId("");
    setDropoffStopId("");
    setErrorMsg("");
    setPendingBooking(null);
  };

  const closeModal = () => {
    setActiveTripId(null);
    setSeatData(null);
    setSelectedSeats([]);
    setPendingBooking(null);
    setErrorMsg("");
    loadStore();
  };

  const toggleSeat = (seat: SeatInfo) => {
    if (seat.state !== "available") return;
    setErrorMsg("");
    setSelectedSeats((prev) =>
      prev.includes(seat.code)
        ? prev.filter((c) => c !== seat.code)
        : [...prev, seat.code]
    );
  };

  const pricing = useMemo(() => {
    if (!seatData || !settings) {
      return { pricePerSeat: 0, totalPrice: 0, depositAmount: 0, eta: "" };
    }
    const pickup =
      seatData.route.stops.find((s) => s.id === pickupStopId) ||
      seatData.route.stops[0];
    const dropoff =
      seatData.route.stops.find((s) => s.id === dropoffStopId) ||
      seatData.route.stops[seatData.route.stops.length - 1];
    const pricePerSeat =
      pickup && dropoff
        ? calculateSegmentPrice(seatData.route, pickup, dropoff)
        : seatData.route.basePrice;
    const totalPrice = pricePerSeat * selectedSeats.length;
    const depositAmount =
      selectedSeats.length > 0
        ? calculateDeposit(totalPrice, selectedSeats.length, settings)
        : 0;
    const amountDue =
      paymentMode === "full" ? totalPrice : depositAmount;
    const eta = dropoff
      ? addMinutesToTime(
          seatData.trip.departureDate,
          seatData.trip.departureTime,
          dropoff.offsetMinutes
        )
      : seatData.trip.departureTime;
    return { pricePerSeat, totalPrice, depositAmount, amountDue, eta };
  }, [seatData, settings, pickupStopId, dropoffStopId, selectedSeats.length, paymentMode]);

  const handleHoldAndBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTripId || selectedSeats.length === 0) {
      setErrorMsg("Vui lòng chọn ít nhất 1 ghế trống.");
      return;
    }
    setSubmitting(true);
    setErrorMsg("");
    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tripId: activeTripId,
          seats: selectedSeats,
          customerName,
          customerPhone,
          pickupStopId,
          dropoffStopId,
          source: "online",
          paymentMode,
          note,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Không thể giữ ghế, vui lòng thử lại.");
        loadTripSeats(activeTripId);
        return;
      }
      setPendingBooking(data.booking);
      loadTripSeats(activeTripId);
    } catch {
      setErrorMsg("Lỗi kết nối máy chủ.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSimulateDeposit = async () => {
    if (!pendingBooking) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/bookings/${pendingBooking.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "confirm_deposit" }),
      });
      const data = await res.json();
      if (res.ok) {
        setPendingBooking(data.booking);
        if (activeTripId) loadTripSeats(activeTripId);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6]">
      <Navbar settings={settings} />

      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-stone-200 bg-stone-900">
        {settings?.heroImageUrl && (
          <img
            src={settings.heroImageUrl}
            alt={settings.name}
            className="absolute inset-0 h-full w-full object-cover opacity-40"
          />
        )}
        <div className="relative mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20">
          <div className="animate-fade-up max-w-2xl">
            <p className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#C9B18F]/40 bg-stone-900/60 px-3.5 py-1 text-xs font-medium text-[#E5CFAF] backdrop-blur">
              <ShieldCheck className="h-3.5 w-3.5" />
              Giữ ghế tức thì · Không trùng chỗ · Cọc VietQR
            </p>
            <h1 className="font-display text-4xl font-semibold tracking-tight text-white sm:text-6xl">
              {settings?.name || "Nhà Xe Cao Cấp"}
            </h1>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-stone-200 sm:text-base">
              {settings?.aboutText ||
                "Đặt vé xe theo tuyến cố định với sơ đồ ghế trực quan, chọn điểm xuống linh hoạt và thời gian xe tới dự kiến rõ ràng."}
            </p>

            <div className="mt-6 flex flex-wrap gap-3">
              <a
                href="#danh-sach-chuyen"
                className="btn-accent inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold"
              >
                Đặt vé xe tuyến
                <ArrowRight className="h-4 w-4" />
              </a>
              <Link
                href="/dich-vu"
                className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-5 py-3 text-sm font-semibold text-white backdrop-blur transition-colors hover:bg-white/20"
              >
                Thuê xe dịch vụ
              </Link>
              {settings?.hotlineRoute && (
                <a
                  href={`tel:${settings.hotlineRoute.replace(/\s+/g, "")}`}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-stone-900/60 px-4 py-3 text-sm font-medium text-[#E5CFAF] backdrop-blur transition-colors hover:bg-stone-900"
                >
                  <Phone className="h-4 w-4" />
                  Tổng đài: {settings.hotlineRoute}
                </a>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Main Content */}
      <main id="danh-sach-chuyen" className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        {/* Search / Filter bar */}
        <div className="card-luxury mb-8 p-4 sm:p-5">
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-stone-500">
                Tuyến đường
              </label>
              <select
                value={filterRouteId}
                onChange={(e) => setFilterRouteId(e.target.value)}
                className="w-full rounded-xl border border-stone-200 bg-[#FAF9F6] px-3.5 py-2.5 text-sm text-stone-900 outline-none focus:border-[#8F6B3E]"
              >
                <option value="all">Tất cả tuyến cố định</option>
                {routes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-stone-500">
                Ngày đi
              </label>
              <input
                type="date"
                value={filterDate}
                onChange={(e) => setFilterDate(e.target.value)}
                className="w-full rounded-xl border border-stone-200 bg-[#FAF9F6] px-3.5 py-2.5 text-sm text-stone-900 outline-none focus:border-[#8F6B3E]"
              />
            </div>
            <div className="flex items-end">
              <button
                type="button"
                onClick={() => {
                  setFilterRouteId("all");
                  setFilterDate("");
                }}
                className="w-full rounded-xl border border-stone-200 bg-white px-4 py-2.5 text-sm font-medium text-stone-700 transition-colors hover:bg-stone-100"
              >
                Xem tất cả chuyến
              </button>
            </div>
          </div>
        </div>

        <div className="mb-5 flex items-end justify-between">
          <div>
            <h2 className="font-display text-3xl font-semibold tracking-tight text-stone-900">
              Chuyến xe theo tuyến
            </h2>
            <p className="mt-1 text-sm text-stone-500">
              Chọn chuyến để xem sơ đồ ghế, điểm đón/xuống và giá vé chi tiết.
            </p>
          </div>
          <span className="text-xs font-medium text-stone-500">
            {filteredTrips.length} chuyến
          </span>
        </div>

        {loading ? (
          <div className="card-luxury p-10 text-center text-sm text-stone-500">
            Đang tải lịch chạy...
          </div>
        ) : filteredTrips.length === 0 ? (
          <div className="card-luxury p-10 text-center text-sm text-stone-500">
            Chưa có chuyến xe phù hợp với bộ lọc. Vui lòng chọn ngày hoặc tuyến khác.
          </div>
        ) : (
          <div className="grid gap-4">
            {filteredTrips.map((trip) => {
              const route = routes.find((r) => r.id === trip.routeId);
              const vehicle = vehicles.find((v) => v.id === trip.vehicleId);
              if (!route || !vehicle) return null;
              const lastStop = route.stops[route.stops.length - 1];
              const arrivalTime = lastStop
                ? addMinutesToTime(
                    trip.departureDate,
                    trip.departureTime,
                    lastStop.offsetMinutes
                  )
                : "";

              return (
                <article
                  key={trip.id}
                  style={{ animationDelay: `${Math.min(trips.indexOf(trip) * 70, 350)}ms` }}
                  className="card-luxury card-luxury-interactive animate-fade-up group flex flex-col overflow-hidden md:flex-row"
                >
                  <div className="h-44 w-full shrink-0 overflow-hidden bg-stone-200 md:h-auto md:w-56">
                    {vehicle.imageUrl ? (
                      <img
                        src={vehicle.imageUrl}
                        alt={vehicle.name}
                        className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-xs text-stone-500">
                        Chưa có ảnh xe
                      </div>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-5">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-[#F5EFE6] px-2.5 py-0.5 text-xs font-medium text-[#755630]">
                            {vehicle.typeLabel}
                          </span>
                          <span className="inline-flex items-center gap-1 text-xs text-stone-500">
                            <Calendar className="h-3.5 w-3.5" />
                            {formatDateVN(trip.departureDate)}
                          </span>
                        </div>
                        <h3 className="mt-2 text-lg font-semibold text-stone-900">
                          {route.name}
                        </h3>
                        <p className="mt-0.5 text-xs text-stone-500">
                          {vehicle.name} · Biển số {vehicle.plateNumber}
                        </p>
                      </div>

                      <div className="text-left sm:text-right">
                        <div className="text-xs text-stone-500">Giá từ</div>
                        <div className="text-xl font-semibold text-[#755630]">
                          {formatVND(
                            route.stops.length > 1
                              ? route.stops[1].priceFromOrigin || route.basePrice
                              : route.basePrice
                          )}
                        </div>
                        <div className="text-[11px] text-stone-500">
                          Toàn tuyến: {formatVND(route.basePrice)}
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-stone-100 pt-3.5 text-sm">
                      <span className="inline-flex items-center gap-1.5 font-medium text-stone-800">
                        <Clock className="h-4 w-4 text-[#8F6B3E]" />
                        {trip.departureTime}
                        {arrivalTime && (
                          <span className="text-stone-400">→ {arrivalTime} (dự kiến)</span>
                        )}
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-stone-600">
                        <MapPin className="h-4 w-4 text-stone-400" />
                        {route.stops.length} điểm đón/xuống
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-stone-600">
                        <Users className="h-4 w-4 text-stone-400" />
                        Còn{" "}
                        <strong className="text-stone-900">
                          {trip.availableSeats}/{trip.totalSeats}
                        </strong>{" "}
                        ghế trống
                      </span>

                      <button
                        type="button"
                        onClick={() => openTrip(trip.id)}
                        className="btn-primary ml-auto rounded-xl px-4 py-2 text-sm font-medium"
                      >
                        Chọn ghế & Đặt vé
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Charter Service Banner */}
        <section className="mt-12 rounded-2xl border border-[#DFD2BE] bg-[#F5EFE6] p-6 sm:p-8">
          <div className="flex flex-col justify-between gap-5 md:flex-row md:items-center">
            <div className="max-w-xl">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#8F6B3E]">
                Xe chạy dịch vụ · Hợp đồng riêng
              </p>
              <h2 className="mt-1 text-2xl font-semibold text-stone-900">
                Thuê xe du lịch, đón tiễn sân bay, cưới hỏi
              </h2>
              <p className="mt-2 text-sm text-stone-600">
                Đội xe đời mới từ 9 đến 24 chỗ sẵn sàng phục vụ theo lịch trình riêng của bạn. Liên hệ trực tiếp tổng đài để được báo giá nhanh.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              {settings?.hotlineCharter && (
                <a
                  href={`tel:${settings.hotlineCharter.replace(/\s+/g, "")}`}
                  className="btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold"
                >
                  <Phone className="h-4 w-4" />
                  Gọi {settings.hotlineCharter}
                </a>
              )}
              <Link
                href="/dich-vu"
                className="inline-flex items-center gap-2 rounded-xl border border-stone-300 bg-white px-5 py-3 text-sm font-medium text-stone-800 hover:bg-stone-50"
              >
                Xem các dòng xe
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="mt-14 border-t border-stone-200 bg-white">
        <div className="mx-auto grid max-w-6xl gap-6 px-4 py-8 text-sm text-stone-600 sm:grid-cols-3 sm:px-6">
          <div>
            <div className="font-semibold text-stone-900">{settings?.name}</div>
            <p className="mt-1 text-xs leading-relaxed text-stone-500">
              {settings?.address}
            </p>
          </div>
          <div>
            <div className="font-semibold text-stone-900">Liên hệ tổng đài</div>
            <p className="mt-1 text-xs">Xe tuyến: {settings?.hotlineRoute}</p>
            <p className="text-xs">Xe dịch vụ: {settings?.hotlineCharter}</p>
          </div>
          <div>
            <div className="font-semibold text-stone-900">Giờ hoạt động</div>
            <p className="mt-1 text-xs">{settings?.workingHours}</p>
            <p className="mt-1 text-xs text-stone-500">
              Hủy / đổi vé đã cọc vui lòng gọi tổng đài.
            </p>
          </div>
        </div>
      </footer>

      {/* Booking Modal */}
      {activeTripId && (
        <div className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-3 backdrop-blur-sm sm:p-6">
          <div className="animate-modal-pop flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-stone-200 px-5 py-4">
              <div>
                <h3 className="text-base font-semibold text-stone-900 sm:text-lg">
                  {seatData?.route.name || "Đang tải sơ đồ ghế..."}
                </h3>
                {seatData && (
                  <p className="text-xs text-stone-500">
                    {formatDateVN(seatData.trip.departureDate)} · Xuất bến{" "}
                    {seatData.trip.departureTime} · {seatData.vehicle.name}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="rounded-lg border border-stone-200 p-2 text-stone-500 hover:bg-stone-100 hover:text-stone-900"
                aria-label="Đóng"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-5">
              {!seatData ? (
                <div className="py-12 text-center text-sm text-stone-500">
                  Đang tải sơ đồ ghế...
                </div>
              ) : pendingBooking ? (
                <div className="mx-auto max-w-lg space-y-5">
                  {pendingBooking.status === "deposited" ? (
                    <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center">
                      <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-700" />
                      <h4 className="mt-3 text-lg font-semibold text-emerald-900">
                        Đặt cọc thành công!
                      </h4>
                      <p className="mt-1 text-sm text-emerald-800">
                        Mã vé của bạn: <strong>{pendingBooking.code}</strong>
                      </p>
                      <p className="mt-2 text-xs text-emerald-700">
                        Ghế {pendingBooking.seats.join(", ")} · {pendingBooking.pickupStopName} →{" "}
                        {pendingBooking.dropoffStopName} (dự kiến tới{" "}
                        {pendingBooking.estimatedArrivalTime})
                      </p>
                      <div className="mt-4 rounded-xl bg-white p-3 text-xs text-stone-600">
                        Đã cọc: <strong>{formatVND(pendingBooking.paidAmount)}</strong> · Còn lại thu trên xe:{" "}
                        <strong>
                          {formatVND(pendingBooking.totalPrice - pendingBooking.paidAmount)}
                        </strong>
                      </div>
                      <p className="mt-4 text-xs text-stone-600">
                        {settings?.cancelPolicyText}
                      </p>
                      <button
                        type="button"
                        onClick={closeModal}
                        className="btn-primary mt-5 w-full rounded-xl py-2.5 text-sm font-medium"
                      >
                        Hoàn tất
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                        <div className="flex items-center justify-between font-semibold">
                          <span>Đang giữ ghế {pendingBooking.seats.join(", ")}</span>
                          <span className="font-mono text-base">
                            {Math.floor(secondsLeft / 60)}:
                            {String(secondsLeft % 60).padStart(2, "0")}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-amber-800">
                          Mã giữ chỗ: <strong>{pendingBooking.code}</strong>. Hết thời gian trên nếu chưa chuyển khoản cọc, ghế sẽ tự động mở lại cho khách khác.
                        </p>
                      </div>

                      {settings && (
                        <div className="rounded-2xl border border-stone-200 p-5 text-center">
                          <div className="text-sm font-semibold text-stone-900">
                            Quét mã VietQR để đặt cọc{" "}
                            <span className="text-[#8F6B3E]">
                              {formatVND(pendingBooking.depositAmount)}
                            </span>
                          </div>
                          <div className="mx-auto my-4 w-56 overflow-hidden rounded-xl border border-stone-200 bg-white p-2">
                            <img
                              src={buildVietQrUrl(
                                settings,
                                pendingBooking.depositAmount,
                                `COC ${pendingBooking.code}`
                              )}
                              alt="Mã VietQR đặt cọc"
                              className="w-full rounded-lg"
                            />
                          </div>
                          <div className="space-y-1 text-xs text-stone-600">
                            <div>
                              Ngân hàng: <strong>{settings.bankName}</strong>
                            </div>
                            <div>
                              Số tài khoản: <strong>{settings.bankAccountNumber}</strong>
                            </div>
                            <div>
                              Chủ tài khoản: <strong>{settings.bankAccountName}</strong>
                            </div>
                            <div>
                              Nội dung CK: <strong>COC {pendingBooking.code}</strong>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={submitting}
                            onClick={handleSimulateDeposit}
                            className="btn-accent mt-5 w-full rounded-xl py-2.5 text-sm font-semibold"
                          >
                            {submitting
                              ? "Đang xác nhận..."
                              : "Xác nhận đã chuyển khoản cọc (Demo)"}
                          </button>
                          <p className="mt-2 text-[11px] text-stone-500">
                            Khi chạy thực tế, hệ thống tự động xác nhận qua webhook ngân hàng.
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div className="grid gap-6 lg:grid-cols-12">
                  {/* Left: Seat Map */}
                  <div className="lg:col-span-7">
                    <div className="mb-3 flex items-center justify-between">
                      <span className="text-sm font-semibold text-stone-900">
                        1. Chọn ghế (cập nhật trực tiếp)
                      </span>
                      <span className="text-xs text-stone-500">
                        Đang chọn:{" "}
                        <strong className="text-[#8F6B3E]">
                          {selectedSeats.length > 0
                            ? selectedSeats.join(", ")
                            : "Chưa chọn"}
                        </strong>
                      </span>
                    </div>
                    <SeatMap
                      vehicle={seatData.vehicle}
                      seats={seatData.seats}
                      selectedSeats={selectedSeats}
                      onSeatClick={toggleSeat}
                    />
                  </div>

                  {/* Right: Stops + Customer Info */}
                  <form
                    onSubmit={handleHoldAndBook}
                    className="space-y-4 rounded-2xl border border-stone-200 bg-[#FAF9F6] p-4 lg:col-span-5"
                  >
                    <div className="text-sm font-semibold text-stone-900">
                      2. Điểm đón / trả & Thông tin khách
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-stone-600">
                        Điểm đón
                      </label>
                      <select
                        value={pickupStopId}
                        onChange={(e) => setPickupStopId(e.target.value)}
                        className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#8F6B3E]"
                      >
                        {seatData.route.stops.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} (dự kiến{" "}
                            {addMinutesToTime(
                              seatData.trip.departureDate,
                              seatData.trip.departureTime,
                              s.offsetMinutes
                            )}
                            )
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-stone-600">
                        Khu vực xuống (giá tính theo điểm xuống)
                      </label>
                      <select
                        value={dropoffStopId}
                        onChange={(e) => setDropoffStopId(e.target.value)}
                        className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#8F6B3E]"
                      >
                        {seatData.route.stops.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} · tới ~
                            {addMinutesToTime(
                              seatData.trip.departureDate,
                              seatData.trip.departureTime,
                              s.offsetMinutes
                            )}{" "}
                            ({formatVND(s.priceFromOrigin)})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-stone-600">
                          Họ tên hành khách *
                        </label>
                        <input
                          required
                          value={customerName}
                          onChange={(e) => setCustomerName(e.target.value)}
                          placeholder="Nguyễn Văn A"
                          className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#8F6B3E]"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-stone-600">
                          Số điện thoại *
                        </label>
                        <input
                          required
                          value={customerPhone}
                          onChange={(e) => setCustomerPhone(e.target.value)}
                          placeholder="0901234567"
                          className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#8F6B3E]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-stone-600">
                        Ghi chú (không bắt buộc)
                      </label>
                      <input
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        placeholder="Ví dụ: đón trước cổng siêu thị..."
                        className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#8F6B3E]"
                      />
                    </div>

                    {/* Payment Mode Toggle */}
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setPaymentMode("deposit")}
                        className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                          paymentMode === "deposit"
                            ? "border-[#A16207] bg-[#F7F1E7] text-[#755630]"
                            : "border-stone-200 bg-white text-stone-600"
                        }`}
                      >
                        Đặt cọc giữ vé
                      </button>
                      <button
                        type="button"
                        onClick={() => setPaymentMode("full")}
                        className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                          paymentMode === "full"
                            ? "border-[#1C1917] bg-[#1C1917] text-white"
                            : "border-stone-200 bg-white text-stone-600"
                        }`}
                      >
                        Thanh toán 100%
                      </button>
                    </div>

                    {/* Price Summary */}
                    <div className="space-y-1.5 rounded-xl border border-stone-200 bg-white p-3.5 text-xs">
                      <div className="flex justify-between text-stone-600">
                        <span>Dự kiến xe tới điểm xuống</span>
                        <strong className="text-stone-900">{pricing.eta}</strong>
                      </div>
                      <div className="flex justify-between text-stone-600">
                        <span>Đơn giá / ghế</span>
                        <span>{formatVND(pricing.pricePerSeat)}</span>
                      </div>
                      <div className="flex justify-between text-stone-600">
                        <span>Tổng tiền vé ({selectedSeats.length} ghế)</span>
                        <strong className="text-stone-900">
                          {formatVND(pricing.totalPrice)}
                        </strong>
                      </div>
                      <div className="flex justify-between border-t border-stone-100 pt-1.5 text-sm font-semibold text-[#755630]">
                        <span>
                          {paymentMode === "full"
                            ? "Thanh toán toàn bộ"
                            : "Tiền cọc giữ vé online"}
                        </span>
                        <span>{formatVND(pricing.amountDue)}</span>
                      </div>
                    </div>

                    {errorMsg && (
                      <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                        {errorMsg}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={submitting || selectedSeats.length === 0}
                      className="btn-accent w-full rounded-xl py-3 text-sm font-semibold disabled:opacity-50"
                    >
                      {submitting
                        ? "Đang khóa ghế..."
                        : `Giữ ghế & Thanh toán cọc`}
                    </button>

                    <p className="text-center text-[11px] text-stone-500">
                      Cần hủy/đổi vé đã cọc? Gọi tổng đài{" "}
                      <strong>{settings?.hotlineRoute}</strong>.
                    </p>
                  </form>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
