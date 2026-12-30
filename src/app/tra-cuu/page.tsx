"use client";

import { useEffect, useState } from "react";
import { Phone, Search } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import type { Booking, CompanySettings, Route, Trip, Vehicle } from "@/lib/types";
import { formatDateVN, formatVND, statusLabel } from "@/lib/format";

interface LookupItem extends Booking {
  trip?: Trip | null;
  route?: Route | null;
  vehicle?: Vehicle | null;
}

export default function LookupPage() {
  const [settings, setSettings] = useState<CompanySettings | null>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<LookupItem[] | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch("/api/store", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => setSettings(data.settings));
  }, []);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setLoading(true);
    try {
      const res = await fetch(
        `/api/bookings?q=${encodeURIComponent(query.trim())}`,
        { cache: "no-store" }
      );
      const data = await res.json();
      setResults(data.bookings || []);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6]">
      <Navbar settings={settings} />

      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <div className="card-luxury p-6 sm:p-8">
          <h1 className="font-display text-3xl font-semibold tracking-tight text-stone-900">
            Tra cứu vé đã đặt
          </h1>
          <p className="mt-1.5 text-sm text-stone-500">
            Nhập số điện thoại hoặc mã vé để kiểm tra trạng thái đặt cọc, số ghế và giờ xe chạy.
          </p>

          <form onSubmit={handleSearch} className="mt-5 flex flex-col gap-3 sm:flex-row">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ví dụ: 0912345678 hoặc HG1024"
              className="flex-1 rounded-xl border border-stone-200 bg-[#FAF9F6] px-4 py-3 text-sm outline-none focus:border-[#8F6B3E]"
            />
            <button
              type="submit"
              disabled={loading}
              className="btn-primary inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold"
            >
              <Search className="h-4 w-4" />
              {loading ? "Đang tìm..." : "Tra cứu"}
            </button>
          </form>

          {settings?.hotlineRoute && (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DFD2BE] bg-[#F5EFE6] px-4 py-3 text-xs text-[#5F4524]">
              <span>
                {settings.cancelPolicyText}
              </span>
              <a
                href={`tel:${settings.hotlineRoute.replace(/\s+/g, "")}`}
                className="inline-flex items-center gap-1.5 font-semibold underline"
              >
                <Phone className="h-3.5 w-3.5" />
                {settings.hotlineRoute}
              </a>
            </div>
          )}
        </div>

        {results !== null && (
          <div className="mt-6 space-y-4">
            {results.length === 0 ? (
              <div className="card-luxury p-8 text-center text-sm text-stone-500">
                Không tìm thấy vé phù hợp với thông tin bạn nhập.
              </div>
            ) : (
              results.map((bk) => (
                <article key={bk.id} className="card-luxury p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-stone-100 pb-3">
                    <div>
                      <div className="text-xs text-stone-500">Mã vé</div>
                      <div className="text-lg font-semibold text-stone-900">
                        {bk.code}
                      </div>
                    </div>
                    <span className="rounded-full bg-[#F5EFE6] px-3 py-1 text-xs font-semibold text-[#755630]">
                      {statusLabel(bk.status)}
                    </span>
                  </div>

                  <div className="mt-3 grid gap-2 text-sm text-stone-700 sm:grid-cols-2">
                    <div>
                      <span className="text-stone-500">Tuyến: </span>
                      <strong>{bk.route?.name || "—"}</strong>
                    </div>
                    <div>
                      <span className="text-stone-500">Khởi hành: </span>
                      <strong>
                        {bk.trip
                          ? `${formatDateVN(bk.trip.departureDate)} · ${bk.trip.departureTime}`
                          : "—"}
                      </strong>
                    </div>
                    <div>
                      <span className="text-stone-500">Ghế: </span>
                      <strong>{bk.seats.join(", ")}</strong>
                    </div>
                    <div>
                      <span className="text-stone-500">Khách: </span>
                      <strong>
                        {bk.customerName} ({bk.customerPhone})
                      </strong>
                    </div>
                    <div className="sm:col-span-2">
                      <span className="text-stone-500">Hành trình: </span>
                      {bk.pickupStopName} → {bk.dropoffStopName}{" "}
                      <span className="text-stone-500">
                        (tới dự kiến ~{bk.estimatedArrivalTime})
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#FAF9F6] px-4 py-3 text-xs">
                    <span>
                      Tổng tiền: <strong>{formatVND(bk.totalPrice)}</strong>
                    </span>
                    <span>
                      Đã thanh toán:{" "}
                      <strong className="text-emerald-700">
                        {formatVND(bk.paidAmount)}
                      </strong>
                    </span>
                    <span>
                      Còn lại thu trên xe:{" "}
                      <strong className="text-[#8F6B3E]">
                        {formatVND(Math.max(0, bk.totalPrice - bk.paidAmount))}
                      </strong>
                    </span>
                  </div>
                </article>
              ))
            )}
          </div>
        )}
      </main>
    </div>
  );
}
