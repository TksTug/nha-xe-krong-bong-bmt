"use client";

import { useEffect, useState } from "react";
import { Check, Phone, ShieldCheck } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import type { CompanySettings, Vehicle } from "@/lib/types";

export default function CharterPage() {
  const [settings, setSettings] = useState<CompanySettings | null>(null);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/store", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        setSettings(data.settings);
        setVehicles(
          (data.vehicles || []).filter((v: Vehicle) => v.availableForCharter)
        );
      })
      .finally(() => setLoading(false));
  }, []);

  const hotline = settings?.hotlineCharter || settings?.hotlineRoute || "";

  return (
    <div className="min-h-screen bg-[#FAF9F6]">
      <Navbar settings={settings} />

      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="mb-10 flex flex-col justify-between gap-5 rounded-2xl border border-stone-200 bg-white p-6 sm:p-10 md:flex-row md:items-center">
          <div className="max-w-2xl">
            <p className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#8F6B3E]">
              <ShieldCheck className="h-4 w-4" />
              Xe chạy dịch vụ · Hợp đồng theo yêu cầu
            </p>
            <h1 className="font-display text-3xl font-semibold tracking-tight text-stone-900 sm:text-5xl">
              Thuê xe du lịch & hợp đồng riêng
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-stone-600">
              Nhận hợp đồng du lịch gia đình, đoàn công ty, đón tiễn sân bay, cưới hỏi và đưa đón sự kiện. Quý khách vui lòng liên hệ trực tiếp tổng đài để được tư vấn lộ trình và báo giá trọn gói.
            </p>
          </div>

          {hotline && (
            <div className="shrink-0">
              <a
                href={`tel:${hotline.replace(/\s+/g, "")}`}
                className="btn-accent inline-flex items-center gap-2 rounded-xl px-6 py-3.5 text-sm font-semibold"
              >
                <Phone className="h-4 w-4" />
                Gọi tổng đài: {hotline}
              </a>
              <p className="mt-2 text-center text-xs text-stone-500">
                {settings?.workingHours}
              </p>
            </div>
          )}
        </div>

        <h2 className="mb-5 text-lg font-semibold text-stone-900">
          Các dòng xe phục vụ hợp đồng
        </h2>

        {loading ? (
          <div className="card-luxury p-10 text-center text-sm text-stone-500">
            Đang tải danh sách xe...
          </div>
        ) : vehicles.length === 0 ? (
          <div className="card-luxury p-10 text-center text-sm text-stone-500">
            Hiện chưa có xe dịch vụ nào được hiển thị.
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {vehicles.map((vehicle) => (
              <article
                key={vehicle.id}
                className="card-luxury flex flex-col overflow-hidden"
              >
                <div className="h-52 bg-stone-200">
                  {vehicle.imageUrl ? (
                    <img
                      src={vehicle.imageUrl}
                      alt={vehicle.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-xs text-stone-500">
                      Chưa có ảnh xe
                    </div>
                  )}
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <span className="w-fit rounded-full bg-[#F5EFE6] px-2.5 py-0.5 text-xs font-medium text-[#755630]">
                    {vehicle.typeLabel}
                  </span>
                  <h3 className="mt-2 text-lg font-semibold text-stone-900">
                    {vehicle.name}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-stone-600">
                    {vehicle.charterDescription ||
                      "Xe đời mới, sạch sẽ, tài xế nhiều năm kinh nghiệm phục vụ tận tâm."}
                  </p>

                  {vehicle.amenities.length > 0 && (
                    <ul className="mt-4 space-y-1.5 text-xs text-stone-600">
                      {vehicle.amenities.map((item) => (
                        <li key={item} className="flex items-center gap-2">
                          <Check className="h-3.5 w-3.5 text-[#8F6B3E]" />
                          {item}
                        </li>
                      ))}
                    </ul>
                  )}

                  {hotline && (
                    <a
                      href={`tel:${hotline.replace(/\s+/g, "")}`}
                      className="btn-primary mt-5 inline-flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-medium"
                    >
                      <Phone className="h-4 w-4" />
                      Liên hệ đặt xe
                    </a>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
