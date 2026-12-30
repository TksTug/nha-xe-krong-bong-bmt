"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bus,
  CalendarClock,
  LayoutGrid,
  Map as MapIcon,
  Plus,
  Settings,
  Trash2,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { SeatMap } from "@/components/SeatMap";
import type {
  Booking,
  BookingStatus,
  CompanySettings,
  Route,
  SeatInfo,
  Trip,
  Vehicle,
} from "@/lib/types";
import { formatDateVN, formatVND, statusLabel, todayISO } from "@/lib/format";

type Tab = "dispatch" | "vehicles" | "routes" | "trips" | "settings";

export default function AdminPage() {
  // Auth state
  const [authChecked, setAuthChecked] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [loginPassword, setLoginPassword] = useState("");
  const [loginError, setLoginError] = useState("");

  const [tab, setTab] = useState<Tab>("dispatch");
  const [settings, setSettings] = useState<CompanySettings | null>(null);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [toast, setToast] = useState("");

  // Dispatch tab state
  const [selectedTripId, setSelectedTripId] = useState("");
  const [seatData, setSeatData] = useState<{
    trip: Trip;
    vehicle: Vehicle;
    route: Route;
    seats: SeatInfo[];
  } | null>(null);
  const [pickedSeats, setPickedSeats] = useState<string[]>([]);
  const [activeBookingSeat, setActiveBookingSeat] = useState<SeatInfo | null>(null);

  // Hotline booking form
  const [hotlineName, setHotlineName] = useState("");
  const [hotlinePhone, setHotlinePhone] = useState("");
  const [hotlinePickup, setHotlinePickup] = useState("");
  const [hotlineDropoff, setHotlineDropoff] = useState("");
  const [hotlineStatus, setHotlineStatus] = useState<BookingStatus>("deposited");
  const [hotlineNote, setHotlineNote] = useState("");

  // Vehicle form
  const [vehForm, setVehForm] = useState({
    name: "",
    plateNumber: "",
    type: "limousine" as Vehicle["type"],
    typeLabel: "Limousine 9 chỗ",
    floors: 1,
    rows: 4,
    cols: 3,
    disabledSlotsText: "",
    imageUrl: "",
    amenitiesText: "WiFi, Cổng sạc USB, Nước uống",
    availableForRoute: true,
    availableForCharter: true,
    charterDescription: "",
  });

  // Route form
  const [routeForm, setRouteForm] = useState({
    name: "",
    origin: "",
    destination: "",
    basePrice: 250000,
    stops: [
      { id: "st-1", name: "Điểm xuất bến", offsetMinutes: 0, priceFromOrigin: 0 },
      { id: "st-2", name: "Điểm cuối tuyến", offsetMinutes: 180, priceFromOrigin: 250000 },
    ],
  });

  // Trip form
  const [tripForm, setTripForm] = useState({
    routeId: "",
    vehicleId: "",
    departureDate: todayISO(),
    departureTime: "08:00",
    driverName: "",
    assistantName: "",
    note: "",
  });

  // Settings form
  const [settingsForm, setSettingsForm] = useState<CompanySettings | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3000);
  };

  const loadStore = useCallback(async () => {
    const res = await fetch("/api/store", { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    setSettings(data.settings);
    setSettingsForm((prev) => prev || data.settings);
    setVehicles(data.vehicles || []);
    setRoutes(data.routes || []);
    setTrips(data.trips || []);
    setBookings(data.bookings || []);
    setSelectedTripId((prev) => prev || data.trips?.[0]?.id || "");
    setTripForm((prev) => ({
      ...prev,
      routeId: prev.routeId || data.routes?.[0]?.id || "",
      vehicleId: prev.vehicleId || data.vehicles?.[0]?.id || "",
    }));
  }, []);

  useEffect(() => {
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        setAuthenticated(Boolean(d.authenticated));
      })
      .finally(() => setAuthChecked(true));
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError("");
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: loginPassword }),
    });
    const data = await res.json();
    if (!res.ok) {
      setLoginError(data.error || "Đăng nhập thất bại.");
      return;
    }
    setAuthenticated(true);
    setLoginPassword("");
    loadStore();
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setAuthenticated(false);
  };

  useEffect(() => {
    loadStore();
  }, [loadStore]);

  const loadTripSeats = useCallback(async (tripId: string) => {
    if (!tripId) return;
    const res = await fetch(`/api/trips/${tripId}/seats`, { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    setSeatData(data);
    setHotlinePickup((prev) => prev || data.route.stops[0]?.id || "");
    setHotlineDropoff(
      (prev) => prev || data.route.stops[data.route.stops.length - 1]?.id || ""
    );
  }, []);

  useEffect(() => {
    if (tab !== "dispatch" || !selectedTripId) return;
    loadTripSeats(selectedTripId);
    const t = setInterval(() => loadTripSeats(selectedTripId), 4000);
    return () => clearInterval(t);
  }, [tab, selectedTripId, loadTripSeats]);

  // Revenue KPIs
  const stats = useMemo(() => {
    const active = bookings.filter((b) => b.status !== "cancelled");
    const totalRevenue = active.reduce((s, b) => s + b.totalPrice, 0);
    const totalCollected = active.reduce((s, b) => s + b.paidAmount, 0);
    const remainingToCollect = Math.max(0, totalRevenue - totalCollected);
    return {
      activeCount: active.length,
      totalRevenue,
      totalCollected,
      remainingToCollect,
    };
  }, [bookings]);

  const handleAdminSeatClick = (seat: SeatInfo) => {
    if (seat.state === "available") {
      setActiveBookingSeat(null);
      setPickedSeats((prev) =>
        prev.includes(seat.code)
          ? prev.filter((c) => c !== seat.code)
          : [...prev, seat.code]
      );
    } else {
      setPickedSeats([]);
      setActiveBookingSeat(seat);
    }
  };

  const handleHotlineBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTripId || pickedSeats.length === 0) return;
    const res = await fetch("/api/bookings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tripId: selectedTripId,
        seats: pickedSeats,
        customerName: hotlineName,
        customerPhone: hotlinePhone,
        pickupStopId: hotlinePickup,
        dropoffStopId: hotlineDropoff,
        source: "hotline",
        status: hotlineStatus,
        note: hotlineNote,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || "Lỗi đặt vé hộ");
      return;
    }
    setPickedSeats([]);
    setHotlineName("");
    setHotlinePhone("");
    setHotlineNote("");
    showToast(`Đã đặt vé tổng đài mã ${data.booking.code}`);
    loadTripSeats(selectedTripId);
    loadStore();
  };

  const handleToggleBlockSeat = async (seatCode: string) => {
    if (!selectedTripId) return;
    await fetch("/api/trips", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: selectedTripId, toggleBlockedSeat: seatCode }),
    });
    setPickedSeats((prev) => prev.filter((s) => s !== seatCode));
    setActiveBookingSeat(null);
    showToast(`Đã cập nhật khóa ghế ${seatCode}`);
    loadTripSeats(selectedTripId);
  };

  const handleBookingAction = async (
    bookingId: string,
    action: "confirm_deposit" | "mark_paid" | "check_in" | "cancel"
  ) => {
    const res = await fetch(`/api/bookings/${bookingId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    if (res.ok) {
      showToast("Đã cập nhật trạng thái vé");
      setActiveBookingSeat(null);
      if (selectedTripId) loadTripSeats(selectedTripId);
      loadStore();
    }
  };

  const handleAddVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/vehicles", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: vehForm.name,
        plateNumber: vehForm.plateNumber,
        type: vehForm.type,
        typeLabel: vehForm.typeLabel,
        floors: Number(vehForm.floors),
        rows: Number(vehForm.rows),
        cols: Number(vehForm.cols),
        disabledSlots: vehForm.disabledSlotsText
          .split(",")
          .map((s) => s.trim().toUpperCase())
          .filter(Boolean),
        imageUrl: vehForm.imageUrl,
        amenities: vehForm.amenitiesText
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        availableForRoute: vehForm.availableForRoute,
        availableForCharter: vehForm.availableForCharter,
        charterDescription: vehForm.charterDescription,
      }),
    });
    if (res.ok) {
      showToast("Đã thêm xe mới");
      setVehForm({
        ...vehForm,
        name: "",
        plateNumber: "",
        disabledSlotsText: "",
        imageUrl: "",
        charterDescription: "",
      });
      loadStore();
    }
  };

  const handleDeleteVehicle = async (id: string) => {
    await fetch(`/api/vehicles?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    showToast("Đã xóa xe");
    loadStore();
  };

  const handleAddRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/routes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(routeForm),
    });
    if (res.ok) {
      showToast("Đã lưu tuyến đường");
      setRouteForm({
        name: "",
        origin: "",
        destination: "",
        basePrice: 250000,
        stops: [
          { id: `st-${Date.now()}-1`, name: "Điểm xuất bến", offsetMinutes: 0, priceFromOrigin: 0 },
          { id: `st-${Date.now()}-2`, name: "Điểm cuối tuyến", offsetMinutes: 180, priceFromOrigin: 250000 },
        ],
      });
      loadStore();
    }
  };

  const handleDeleteRoute = async (id: string) => {
    await fetch(`/api/routes?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    showToast("Đã xóa tuyến đường");
    loadStore();
  };

  const handleAddTrip = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/trips", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(tripForm),
    });
    if (res.ok) {
      showToast("Đã tạo chuyến xe mới");
      loadStore();
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settingsForm) return;
    const res = await fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(settingsForm),
    });
    if (res.ok) {
      const data = await res.json();
      setSettings(data.settings);
      setSettingsForm(data.settings);
      showToast("Đã lưu cài đặt thương hiệu nhà xe");
    }
  };

  const tripBookings = useMemo(
    () =>
      bookings.filter(
        (b) => b.tripId === selectedTripId && b.status !== "cancelled"
      ),
    [bookings, selectedTripId]
  );

  const handleExportManifestCSV = () => {
    const header = [
      "Ma ve",
      "Ghe",
      "Khach hang",
      "So dien thoai",
      "Diem don",
      "Diem xuong",
      "Gio toi du kien",
      "Nguon",
      "Trang thai",
      "Tong tien",
      "Da thu",
      "Con thu tren xe",
      "Ghi chu",
    ];
    const rows = tripBookings.map((b) => [
      b.code,
      b.seats.join(" "),
      b.customerName,
      b.customerPhone,
      b.pickupStopName,
      b.dropoffStopName,
      b.estimatedArrivalTime,
      b.source === "online" ? "Online" : "Tong dai",
      statusLabel(b.status),
      b.totalPrice,
      b.paidAmount,
      Math.max(0, b.totalPrice - b.paidAmount),
      (b.note || "").replaceAll('"', '""'),
    ]);
    const csv =
      "\uFEFF" +
      [header, ...rows]
        .map((r) => r.map((cell) => `"${cell}"`).join(","))
        .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `phoi-xe-${selectedTripId || "chuyen"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Đã xuất file phơi xe CSV");
  };

  const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
    { id: "dispatch", label: "Sơ đồ & Tổng đài", icon: <LayoutGrid className="h-4 w-4" /> },
    { id: "vehicles", label: "Đội xe", icon: <Bus className="h-4 w-4" /> },
    { id: "routes", label: "Tuyến & Điểm dừng", icon: <MapIcon className="h-4 w-4" /> },
    { id: "trips", label: "Lịch chạy", icon: <CalendarClock className="h-4 w-4" /> },
    { id: "settings", label: "Cài đặt nhà xe", icon: <Settings className="h-4 w-4" /> },
  ];

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-[#FAFAF9]">
        <Navbar settings={settings} />
        <main className="mx-auto max-w-md px-4 py-20 text-center text-sm text-stone-500">
          Đang kiểm tra phiên quản trị...
        </main>
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="min-h-screen bg-[#FAFAF9]">
        <Navbar settings={settings} />
        <main className="mx-auto flex max-w-md flex-col justify-center px-4 py-16">
          <form
            onSubmit={handleLogin}
            className="card-luxury animate-fade-up space-y-5 p-7"
          >
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-[#A16207]">
                Khu vực nội bộ
              </div>
              <h1 className="font-display mt-1 text-3xl font-semibold text-stone-900">
                Đăng nhập Quản trị
              </h1>
              <p className="mt-1.5 text-sm text-stone-500">
                Nhập mật khẩu quản trị nhà xe để điều phối ghế, đặt vé tổng đài và chỉnh sửa thông tin.
              </p>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-stone-600">
                Mật khẩu quản trị
              </label>
              <input
                type="password"
                required
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="Nhập mật khẩu..."
                className="w-full rounded-xl border border-stone-200 bg-[#FAFAF9] px-3.5 py-2.5 text-sm outline-none focus:border-[#A16207]"
              />
            </div>

            {loginError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {loginError}
              </div>
            )}

            <button
              type="submit"
              className="btn-primary w-full rounded-xl py-3 text-sm font-semibold"
            >
              Đăng nhập
            </button>
          </form>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF9F6]">
      <Navbar settings={settings} />

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-semibold tracking-tight text-stone-900">
              Bảng quản trị nhà xe
            </h1>
            <p className="mt-1 text-sm text-stone-500">
              Điều phối sơ đồ ghế, đặt vé tổng đài, quản lý đội xe, tuyến đường và thương hiệu.
            </p>
          </div>
          <div className="flex items-center gap-3">
            {toast && (
              <div className="rounded-xl bg-stone-900 px-4 py-2 text-xs font-medium text-white shadow">
                {toast}
              </div>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-xl border border-stone-300 bg-white px-4 py-2 text-xs font-medium text-stone-700 transition-colors hover:bg-stone-100"
            >
              Đăng xuất
            </button>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="card-luxury p-4">
            <div className="text-xs text-stone-500">Số đơn hoạt động</div>
            <div className="mt-1 text-2xl font-semibold text-stone-900">
              {stats.activeCount}
            </div>
          </div>
          <div className="card-luxury p-4">
            <div className="text-xs text-stone-500">Tổng giá trị vé</div>
            <div className="mt-1 text-2xl font-semibold text-stone-900">
              {formatVND(stats.totalRevenue)}
            </div>
          </div>
          <div className="card-luxury p-4">
            <div className="text-xs text-stone-500">Đã thu (cọc + đủ)</div>
            <div className="mt-1 text-2xl font-semibold text-emerald-700">
              {formatVND(stats.totalCollected)}
            </div>
          </div>
          <div className="card-luxury p-4">
            <div className="text-xs text-stone-500">Còn thu trên xe</div>
            <div className="mt-1 text-2xl font-semibold text-[#8F6B3E]">
              {formatVND(stats.remainingToCollect)}
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="mb-6 flex gap-2 overflow-x-auto pb-1">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition-colors ${
                tab === t.id
                  ? "bg-stone-900 text-white"
                  : "border border-stone-200 bg-white text-stone-700 hover:bg-stone-100"
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>

        {/* TAB 1: Dispatch & Hotline Booking */}
        {tab === "dispatch" && (
          <div className="space-y-6">
            <div className="card-luxury p-5">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex-1 min-w-[240px]">
                  <label className="mb-1 block text-xs font-medium text-stone-500">
                    Chọn chuyến để điều phối ghế
                  </label>
                  <select
                    value={selectedTripId}
                    onChange={(e) => {
                      setSelectedTripId(e.target.value);
                      setPickedSeats([]);
                      setActiveBookingSeat(null);
                      setHotlinePickup("");
                      setHotlineDropoff("");
                    }}
                    className="w-full rounded-xl border border-stone-200 bg-[#FAF9F6] px-3.5 py-2.5 text-sm outline-none focus:border-[#8F6B3E]"
                  >
                    {trips.map((t) => {
                      const r = routes.find((x) => x.id === t.routeId);
                      const v = vehicles.find((x) => x.id === t.vehicleId);
                      return (
                        <option key={t.id} value={t.id}>
                          {r?.name || "?"} · {formatDateVN(t.departureDate)}{" "}
                          {t.departureTime} · {v?.name || ""}
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>

              {seatData && (
                <div className="grid gap-6 lg:grid-cols-12">
                  <div className="lg:col-span-7">
                    <SeatMap
                      vehicle={seatData.vehicle}
                      seats={seatData.seats}
                      selectedSeats={pickedSeats}
                      onSeatClick={handleAdminSeatClick}
                      adminMode
                    />
                  </div>

                  <div className="space-y-4 lg:col-span-5">
                    {activeBookingSeat ? (
                      <div className="rounded-2xl border border-stone-200 bg-[#FAF9F6] p-4 space-y-3">
                        <div className="flex items-center justify-between">
                          <h3 className="text-sm font-semibold text-stone-900">
                            Chi tiết ghế {activeBookingSeat.code}
                          </h3>
                          <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-medium text-stone-700 border border-stone-200">
                            {activeBookingSeat.state === "blocked"
                              ? "Đang khóa"
                              : statusLabel(activeBookingSeat.state)}
                          </span>
                        </div>

                        {activeBookingSeat.state === "blocked" ? (
                          <button
                            type="button"
                            onClick={() => handleToggleBlockSeat(activeBookingSeat.code)}
                            className="btn-primary w-full rounded-xl py-2.5 text-sm font-medium"
                          >
                            Mở khóa ghế {activeBookingSeat.code}
                          </button>
                        ) : (
                          <div className="space-y-2 text-xs text-stone-700">
                            <div>
                              Mã vé: <strong>{activeBookingSeat.bookingCode}</strong>
                            </div>
                            <div>
                              Khách: <strong>{activeBookingSeat.customerName}</strong> (
                              {activeBookingSeat.customerPhone})
                            </div>
                            <div>
                              Điểm xuống: <strong>{activeBookingSeat.dropoffStopName}</strong>
                            </div>
                            <div>
                              Đã thu: <strong>{formatVND(activeBookingSeat.paidAmount || 0)}</strong>{" "}
                              / {formatVND(activeBookingSeat.totalPrice || 0)}
                            </div>

                            {activeBookingSeat.bookingId && (
                              <div className="grid grid-cols-2 gap-2 pt-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleBookingAction(
                                      activeBookingSeat.bookingId!,
                                      "confirm_deposit"
                                    )
                                  }
                                  className="rounded-lg border border-[#C9B18F] bg-[#F5EFE6] py-2 font-medium text-[#5F4524]"
                                >
                                  Xác nhận đã cọc
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleBookingAction(
                                      activeBookingSeat.bookingId!,
                                      "mark_paid"
                                    )
                                  }
                                  className="rounded-lg bg-stone-800 py-2 font-medium text-white"
                                >
                                  Đã thu đủ tiền
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleBookingAction(
                                      activeBookingSeat.bookingId!,
                                      "check_in"
                                    )
                                  }
                                  className="rounded-lg bg-emerald-800 py-2 font-medium text-white"
                                >
                                  Đã lên xe
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleBookingAction(
                                      activeBookingSeat.bookingId!,
                                      "cancel"
                                    )
                                  }
                                  className="rounded-lg border border-red-200 bg-red-50 py-2 font-medium text-red-700"
                                >
                                  Hủy vé (nhả ghế)
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    ) : (
                      <form
                        onSubmit={handleHotlineBook}
                        className="rounded-2xl border border-stone-200 bg-[#FAF9F6] p-4 space-y-3"
                      >
                        <div className="flex items-center justify-between">
                          <h3 className="text-sm font-semibold text-stone-900">
                            Đặt vé hộ (Tổng đài)
                          </h3>
                          <span className="text-xs font-medium text-[#8F6B3E]">
                            Ghế: {pickedSeats.length > 0 ? pickedSeats.join(", ") : "—"}
                          </span>
                        </div>

                        <input
                          required
                          value={hotlineName}
                          onChange={(e) => setHotlineName(e.target.value)}
                          placeholder="Tên khách hàng *"
                          className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#8F6B3E]"
                        />
                        <input
                          required
                          value={hotlinePhone}
                          onChange={(e) => setHotlinePhone(e.target.value)}
                          placeholder="SĐT khách hàng *"
                          className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#8F6B3E]"
                        />

                        <div className="grid grid-cols-2 gap-2">
                          <select
                            value={hotlinePickup}
                            onChange={(e) => setHotlinePickup(e.target.value)}
                            className="rounded-xl border border-stone-200 bg-white px-2.5 py-2 text-xs outline-none"
                          >
                            {seatData.route.stops.map((s) => (
                              <option key={s.id} value={s.id}>
                                Đón: {s.name}
                              </option>
                            ))}
                          </select>
                          <select
                            value={hotlineDropoff}
                            onChange={(e) => setHotlineDropoff(e.target.value)}
                            className="rounded-xl border border-stone-200 bg-white px-2.5 py-2 text-xs outline-none"
                          >
                            {seatData.route.stops.map((s) => (
                              <option key={s.id} value={s.id}>
                                Xuống: {s.name}
                              </option>
                            ))}
                          </select>
                        </div>

                        <select
                          value={hotlineStatus}
                          onChange={(e) =>
                            setHotlineStatus(e.target.value as BookingStatus)
                          }
                          className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm outline-none"
                        >
                          <option value="pending_deposit">Giữ chỗ tạm (chờ cọc)</option>
                          <option value="deposited">Đã cọc</option>
                          <option value="paid">Đã thanh toán đủ</option>
                        </select>

                        <input
                          value={hotlineNote}
                          onChange={(e) => setHotlineNote(e.target.value)}
                          placeholder="Ghi chú tổng đài..."
                          className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm outline-none"
                        />

                        <div className="flex gap-2">
                          <button
                            type="submit"
                            disabled={pickedSeats.length === 0}
                            className="btn-accent flex-1 rounded-xl py-2.5 text-sm font-semibold disabled:opacity-50"
                          >
                            Lưu vé tổng đài
                          </button>
                          {pickedSeats.length === 1 && (
                            <button
                              type="button"
                              onClick={() => handleToggleBlockSeat(pickedSeats[0])}
                              className="rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-xs font-medium text-stone-700"
                            >
                              Khóa ghế
                            </button>
                          )}
                        </div>
                      </form>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Passenger Manifest */}
            <div className="card-luxury overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 px-5 py-3.5">
                <span className="text-sm font-semibold text-stone-900">
                  Danh sách hành khách (Phơi xe) — {tripBookings.length} đơn
                </span>
                <button
                  type="button"
                  onClick={handleExportManifestCSV}
                  disabled={tripBookings.length === 0}
                  className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 transition-colors hover:bg-stone-100 disabled:opacity-50"
                >
                  Xuất phơi xe (CSV / Excel)
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAF9F6] text-stone-500">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Mã vé</th>
                      <th className="px-4 py-2.5 font-medium">Ghế</th>
                      <th className="px-4 py-2.5 font-medium">Khách hàng</th>
                      <th className="px-4 py-2.5 font-medium">Điểm xuống / Giờ tới</th>
                      <th className="px-4 py-2.5 font-medium">Nguồn</th>
                      <th className="px-4 py-2.5 font-medium">Trạng thái</th>
                      <th className="px-4 py-2.5 font-medium text-right">Còn thu</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {tripBookings.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-6 text-center text-stone-500">
                          Chưa có hành khách nào trên chuyến này.
                        </td>
                      </tr>
                    ) : (
                      tripBookings.map((b) => (
                        <tr key={b.id}>
                          <td className="px-4 py-3 font-semibold">{b.code}</td>
                          <td className="px-4 py-3">{b.seats.join(", ")}</td>
                          <td className="px-4 py-3">
                            <div className="font-medium text-stone-900">{b.customerName}</div>
                            <div className="text-stone-500">{b.customerPhone}</div>
                          </td>
                          <td className="px-4 py-3">
                            {b.dropoffStopName}{" "}
                            <span className="text-stone-400">
                              (~{b.estimatedArrivalTime})
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            {b.source === "online" ? "Online" : "Tổng đài"}
                          </td>
                          <td className="px-4 py-3">{statusLabel(b.status)}</td>
                          <td className="px-4 py-3 text-right font-semibold text-[#8F6B3E]">
                            {formatVND(Math.max(0, b.totalPrice - b.paidAmount))}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: Vehicles */}
        {tab === "vehicles" && (
          <div className="grid gap-6 lg:grid-cols-12">
            <form
              onSubmit={handleAddVehicle}
              className="card-luxury space-y-3 p-5 lg:col-span-5"
            >
              <h2 className="text-base font-semibold text-stone-900">
                Thêm xe mới vào đội xe
              </h2>
              <input
                required
                value={vehForm.name}
                onChange={(e) => setVehForm({ ...vehForm, name: e.target.value })}
                placeholder="Tên xe (VD: Limousine VIP 11 chỗ)"
                className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  required
                  value={vehForm.plateNumber}
                  onChange={(e) =>
                    setVehForm({ ...vehForm, plateNumber: e.target.value })
                  }
                  placeholder="Biển số"
                  className="rounded-xl border border-stone-200 px-3 py-2 text-sm"
                />
                <input
                  value={vehForm.typeLabel}
                  onChange={(e) =>
                    setVehForm({ ...vehForm, typeLabel: e.target.value })
                  }
                  placeholder="Loại xe hiển thị"
                  className="rounded-xl border border-stone-200 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <label className="text-xs text-stone-600">
                  Số tầng
                  <input
                    type="number"
                    min={1}
                    max={2}
                    value={vehForm.floors}
                    onChange={(e) =>
                      setVehForm({ ...vehForm, floors: Number(e.target.value) })
                    }
                    className="mt-1 w-full rounded-xl border border-stone-200 px-2.5 py-1.5 text-sm"
                  />
                </label>
                <label className="text-xs text-stone-600">
                  Số hàng
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={vehForm.rows}
                    onChange={(e) =>
                      setVehForm({ ...vehForm, rows: Number(e.target.value) })
                    }
                    className="mt-1 w-full rounded-xl border border-stone-200 px-2.5 py-1.5 text-sm"
                  />
                </label>
                <label className="text-xs text-stone-600">
                  Số cột
                  <input
                    type="number"
                    min={1}
                    max={6}
                    value={vehForm.cols}
                    onChange={(e) =>
                      setVehForm({ ...vehForm, cols: Number(e.target.value) })
                    }
                    className="mt-1 w-full rounded-xl border border-stone-200 px-2.5 py-1.5 text-sm"
                  />
                </label>
              </div>
              <input
                value={vehForm.disabledSlotsText}
                onChange={(e) =>
                  setVehForm({ ...vehForm, disabledSlotsText: e.target.value })
                }
                placeholder="Ô lối đi bỏ trống (VD: A2, A5)"
                className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              />
              <input
                value={vehForm.imageUrl}
                onChange={(e) =>
                  setVehForm({ ...vehForm, imageUrl: e.target.value })
                }
                placeholder="Link ảnh xe (URL)"
                className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              />
              <input
                value={vehForm.amenitiesText}
                onChange={(e) =>
                  setVehForm({ ...vehForm, amenitiesText: e.target.value })
                }
                placeholder="Tiện ích (cách nhau dấu phẩy)"
                className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              />
              <div className="flex gap-4 text-xs text-stone-700">
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={vehForm.availableForRoute}
                    onChange={(e) =>
                      setVehForm({ ...vehForm, availableForRoute: e.target.checked })
                    }
                  />
                  Chạy tuyến
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={vehForm.availableForCharter}
                    onChange={(e) =>
                      setVehForm({ ...vehForm, availableForCharter: e.target.checked })
                    }
                  />
                  Chạy dịch vụ
                </label>
              </div>
              <button
                type="submit"
                className="btn-primary inline-flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold"
              >
                <Plus className="h-4 w-4" />
                Thêm xe
              </button>
            </form>

            <div className="space-y-3 lg:col-span-7">
              {vehicles.map((v) => (
                <div
                  key={v.id}
                  className="card-luxury flex items-center gap-4 p-4"
                >
                  <div className="h-20 w-28 shrink-0 overflow-hidden rounded-xl bg-stone-200">
                    {v.imageUrl && (
                      <img
                        src={v.imageUrl}
                        alt={v.name}
                        className="h-full w-full object-cover"
                      />
                    )}
                  </div>
                  <div className="flex-1">
                    <div className="font-semibold text-stone-900">{v.name}</div>
                    <div className="text-xs text-stone-500">
                      {v.typeLabel} · Biển số {v.plateNumber} · {v.floors} tầng (
                      {v.rows}×{v.cols})
                    </div>
                    <div className="mt-1 flex gap-2 text-[11px]">
                      {v.availableForRoute && (
                        <span className="rounded bg-[#F5EFE6] px-2 py-0.5 text-[#755630]">
                          Xe tuyến
                        </span>
                      )}
                      {v.availableForCharter && (
                        <span className="rounded bg-stone-100 px-2 py-0.5 text-stone-700">
                          Xe dịch vụ
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteVehicle(v.id)}
                    className="rounded-lg p-2 text-stone-400 hover:bg-red-50 hover:text-red-600"
                    aria-label="Xóa xe"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 3: Routes & Stops */}
        {tab === "routes" && (
          <div className="grid gap-6 lg:grid-cols-12">
            <form
              onSubmit={handleAddRoute}
              className="card-luxury space-y-3 p-5 lg:col-span-6"
            >
              <h2 className="text-base font-semibold text-stone-900">
                Thêm tuyến & các điểm dừng
              </h2>
              <input
                required
                value={routeForm.name}
                onChange={(e) =>
                  setRouteForm({ ...routeForm, name: e.target.value })
                }
                placeholder="Tên tuyến (VD: TP.HCM → Nha Trang)"
                className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-3 gap-2">
                <input
                  required
                  value={routeForm.origin}
                  onChange={(e) =>
                    setRouteForm({ ...routeForm, origin: e.target.value })
                  }
                  placeholder="Điểm đi"
                  className="rounded-xl border border-stone-200 px-3 py-2 text-sm"
                />
                <input
                  required
                  value={routeForm.destination}
                  onChange={(e) =>
                    setRouteForm({ ...routeForm, destination: e.target.value })
                  }
                  placeholder="Điểm đến"
                  className="rounded-xl border border-stone-200 px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  value={routeForm.basePrice}
                  onChange={(e) =>
                    setRouteForm({
                      ...routeForm,
                      basePrice: Number(e.target.value),
                    })
                  }
                  placeholder="Giá toàn tuyến"
                  className="rounded-xl border border-stone-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="space-y-2 pt-2">
                <div className="flex items-center justify-between text-xs font-semibold text-stone-700">
                  <span>Điểm dừng (phút ước tính & giá tới điểm đó)</span>
                  <button
                    type="button"
                    onClick={() =>
                      setRouteForm({
                        ...routeForm,
                        stops: [
                          ...routeForm.stops,
                          {
                            id: `st-${Date.now()}`,
                            name: "",
                            offsetMinutes: 60,
                            priceFromOrigin: 100000,
                          },
                        ],
                      })
                    }
                    className="text-[#8F6B3E] hover:underline"
                  >
                    + Thêm điểm
                  </button>
                </div>
                {routeForm.stops.map((st, idx) => (
                  <div key={st.id} className="grid grid-cols-12 gap-1.5">
                    <input
                      value={st.name}
                      onChange={(e) => {
                        const stops = [...routeForm.stops];
                        stops[idx] = { ...stops[idx], name: e.target.value };
                        setRouteForm({ ...routeForm, stops });
                      }}
                      placeholder="Tên khu vực"
                      className="col-span-6 rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="number"
                      value={st.offsetMinutes}
                      onChange={(e) => {
                        const stops = [...routeForm.stops];
                        stops[idx] = {
                          ...stops[idx],
                          offsetMinutes: Number(e.target.value),
                        };
                        setRouteForm({ ...routeForm, stops });
                      }}
                      placeholder="Phút"
                      className="col-span-3 rounded-lg border border-stone-200 px-2 py-1.5 text-xs"
                    />
                    <input
                      type="number"
                      value={st.priceFromOrigin}
                      onChange={(e) => {
                        const stops = [...routeForm.stops];
                        stops[idx] = {
                          ...stops[idx],
                          priceFromOrigin: Number(e.target.value),
                        };
                        setRouteForm({ ...routeForm, stops });
                      }}
                      placeholder="Giá"
                      className="col-span-3 rounded-lg border border-stone-200 px-2 py-1.5 text-xs"
                    />
                  </div>
                ))}
              </div>

              <button
                type="submit"
                className="btn-primary w-full rounded-xl py-2.5 text-sm font-semibold"
              >
                Lưu tuyến đường
              </button>
            </form>

            <div className="space-y-3 lg:col-span-6">
              {routes.map((r) => (
                <div key={r.id} className="card-luxury p-4">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="font-semibold text-stone-900">{r.name}</div>
                      <div className="text-xs text-stone-500">
                        Giá toàn tuyến: {formatVND(r.basePrice)} · {r.stops.length} điểm dừng
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteRoute(r.id)}
                      className="rounded-lg p-1.5 text-stone-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="mt-3 space-y-1 text-xs text-stone-600">
                    {r.stops.map((s) => (
                      <div key={s.id} className="flex justify-between">
                        <span>{s.name}</span>
                        <span className="text-stone-400">
                          +{s.offsetMinutes} phút · {formatVND(s.priceFromOrigin)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 4: Trips */}
        {tab === "trips" && (
          <div className="grid gap-6 lg:grid-cols-12">
            <form
              onSubmit={handleAddTrip}
              className="card-luxury space-y-3 p-5 lg:col-span-5"
            >
              <h2 className="text-base font-semibold text-stone-900">
                Tạo chuyến xe mới
              </h2>
              <select
                value={tripForm.routeId}
                onChange={(e) =>
                  setTripForm({ ...tripForm, routeId: e.target.value })
                }
                className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              >
                {routes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
              <select
                value={tripForm.vehicleId}
                onChange={(e) =>
                  setTripForm({ ...tripForm, vehicleId: e.target.value })
                }
                className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              >
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} ({v.plateNumber})
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  value={tripForm.departureDate}
                  onChange={(e) =>
                    setTripForm({ ...tripForm, departureDate: e.target.value })
                  }
                  className="rounded-xl border border-stone-200 px-3 py-2 text-sm"
                />
                <input
                  type="time"
                  value={tripForm.departureTime}
                  onChange={(e) =>
                    setTripForm({ ...tripForm, departureTime: e.target.value })
                  }
                  className="rounded-xl border border-stone-200 px-3 py-2 text-sm"
                />
              </div>
              <input
                value={tripForm.driverName}
                onChange={(e) =>
                  setTripForm({ ...tripForm, driverName: e.target.value })
                }
                placeholder="Tên tài xế"
                className="w-full rounded-xl border border-stone-200 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="btn-primary w-full rounded-xl py-2.5 text-sm font-semibold"
              >
                Thêm chuyến xe
              </button>
            </form>

            <div className="space-y-3 lg:col-span-7">
              {trips.map((t) => {
                const r = routes.find((x) => x.id === t.routeId);
                const v = vehicles.find((x) => x.id === t.vehicleId);
                return (
                  <div key={t.id} className="card-luxury flex items-center justify-between p-4">
                    <div>
                      <div className="font-semibold text-stone-900">
                        {r?.name || "—"}
                      </div>
                      <div className="text-xs text-stone-500">
                        {formatDateVN(t.departureDate)} · {t.departureTime} ·{" "}
                        {v?.name || "—"} · Tài xế: {t.driverName || "Chưa gán"}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 5: Company Settings */}
        {tab === "settings" && settingsForm && (
          <form onSubmit={handleSaveSettings} className="card-luxury space-y-5 p-6">
            <h2 className="text-lg font-semibold text-stone-900">
              Cá nhân hóa thông tin & thương hiệu nhà xe
            </h2>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="text-xs font-medium text-stone-600">
                Tên nhà xe
                <input
                  value={settingsForm.name}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, name: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm text-stone-900"
                />
              </label>
              <label className="text-xs font-medium text-stone-600">
                Slogan
                <input
                  value={settingsForm.slogan}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, slogan: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm text-stone-900"
                />
              </label>
              <label className="text-xs font-medium text-stone-600">
                SĐT tổng đài (Xe tuyến)
                <input
                  value={settingsForm.hotlineRoute}
                  onChange={(e) =>
                    setSettingsForm({
                      ...settingsForm,
                      hotlineRoute: e.target.value,
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm text-stone-900"
                />
              </label>
              <label className="text-xs font-medium text-stone-600">
                SĐT tổng đài (Xe dịch vụ)
                <input
                  value={settingsForm.hotlineCharter}
                  onChange={(e) =>
                    setSettingsForm({
                      ...settingsForm,
                      hotlineCharter: e.target.value,
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm text-stone-900"
                />
              </label>
              <label className="text-xs font-medium text-stone-600">
                Link Logo (URL)
                <input
                  value={settingsForm.logoUrl}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, logoUrl: e.target.value })
                  }
                  placeholder="https://..."
                  className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm text-stone-900"
                />
              </label>
              <label className="text-xs font-medium text-stone-600">
                Link ảnh bìa / Banner (URL)
                <input
                  value={settingsForm.heroImageUrl}
                  onChange={(e) =>
                    setSettingsForm({
                      ...settingsForm,
                      heroImageUrl: e.target.value,
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm text-stone-900"
                />
              </label>
              <label className="text-xs font-medium text-stone-600 sm:col-span-2">
                Địa chỉ nhà xe / bến xe
                <input
                  value={settingsForm.address}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, address: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm text-stone-900"
                />
              </label>
              <label className="text-xs font-medium text-stone-600 sm:col-span-2">
                Giới thiệu ngắn
                <textarea
                  rows={2}
                  value={settingsForm.aboutText}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, aboutText: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm text-stone-900"
                />
              </label>
            </div>

            <div className="border-t border-stone-200 pt-4">
              <h3 className="mb-3 text-sm font-semibold text-stone-900">
                Cấu hình đặt cọc & VietQR
              </h3>
              <div className="grid gap-4 sm:grid-cols-3">
                <label className="text-xs font-medium text-stone-600">
                  Kiểu cọc
                  <select
                    value={settingsForm.depositType}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        depositType: e.target.value as "percent" | "fixed",
                      })
                    }
                    className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm text-stone-900"
                  >
                    <option value="fixed">Số tiền cố định / ghế</option>
                    <option value="percent">Phần trăm (%) tổng vé</option>
                  </select>
                </label>
                <label className="text-xs font-medium text-stone-600">
                  Mức cọc
                  <input
                    type="number"
                    value={settingsForm.depositValue}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        depositValue: Number(e.target.value),
                      })
                    }
                    className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm text-stone-900"
                  />
                </label>
                <label className="text-xs font-medium text-stone-600">
                  Thời gian giữ ghế (phút)
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={settingsForm.holdMinutes}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        holdMinutes: Number(e.target.value),
                      })
                    }
                    className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm text-stone-900"
                  />
                </label>
                <label className="text-xs font-medium text-stone-600">
                  Mã ngân hàng (VietQR)
                  <input
                    value={settingsForm.bankCode}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, bankCode: e.target.value })
                    }
                    placeholder="MB, VCB, ACB..."
                    className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm text-stone-900"
                  />
                </label>
                <label className="text-xs font-medium text-stone-600">
                  Số tài khoản
                  <input
                    value={settingsForm.bankAccountNumber}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        bankAccountNumber: e.target.value,
                      })
                    }
                    className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm text-stone-900"
                  />
                </label>
                <label className="text-xs font-medium text-stone-600">
                  Tên chủ tài khoản
                  <input
                    value={settingsForm.bankAccountName}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        bankAccountName: e.target.value,
                      })
                    }
                    className="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-sm text-stone-900"
                  />
                </label>
              </div>
            </div>

            <button
              type="submit"
              className="btn-accent rounded-xl px-6 py-3 text-sm font-semibold"
            >
              Lưu toàn bộ cài đặt
            </button>
          </form>
        )}
      </main>
    </div>
  );
}
