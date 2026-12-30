"use client";

import type { SeatInfo, Vehicle } from "@/lib/types";
import { seatCodeFor } from "@/lib/format";

interface SeatMapProps {
  vehicle: Vehicle;
  seats: SeatInfo[];
  selectedSeats: string[];
  onSeatClick: (seat: SeatInfo) => void;
  adminMode?: boolean;
}

const STATE_STYLES: Record<SeatInfo["state"], string> = {
  available:
    "bg-white border-stone-300 text-stone-800 hover:border-[#8F6B3E] hover:bg-[#FAF5ED] cursor-pointer",
  holding:
    "bg-amber-50 border-amber-300 text-amber-800 cursor-not-allowed",
  deposited:
    "bg-[#EDE2D2] border-[#C9B18F] text-[#5F4524] cursor-not-allowed",
  paid: "bg-stone-800 border-stone-800 text-white cursor-not-allowed",
  checked_in:
    "bg-emerald-800 border-emerald-800 text-white cursor-not-allowed",
  blocked:
    "bg-stone-100 border-dashed border-stone-300 text-stone-400 cursor-not-allowed",
};

export function SeatMap({
  vehicle,
  seats,
  selectedSeats,
  onSeatClick,
  adminMode = false,
}: SeatMapProps) {
  const seatLookup = new Map(seats.map((s) => [s.code, s]));

  return (
    <div className="space-y-5">
      {/* Legend */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-stone-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3.5 w-3.5 rounded border border-stone-300 bg-white" />
          Trống
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3.5 w-3.5 rounded border border-[#8F6B3E] bg-[#8F6B3E]" />
          Đang chọn
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3.5 w-3.5 rounded border border-amber-300 bg-amber-50" />
          Đang giữ chỗ
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3.5 w-3.5 rounded border border-[#C9B18F] bg-[#EDE2D2]" />
          Đã cọc
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3.5 w-3.5 rounded border border-stone-800 bg-stone-800" />
          Đã thanh toán
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3.5 w-3.5 rounded border border-dashed border-stone-300 bg-stone-100" />
          Khóa
        </span>
      </div>

      {/* Floors */}
      <div
        className={`grid gap-5 ${
          vehicle.floors === 2 ? "md:grid-cols-2" : "max-w-md"
        }`}
      >
        {Array.from({ length: vehicle.floors }, (_, fIdx) => {
          const floor = fIdx + 1;
          return (
            <div
              key={floor}
              className="rounded-2xl border border-stone-200 bg-[#FAF9F6] p-4"
            >
              <div className="mb-3 flex items-center justify-between border-b border-stone-200 pb-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                  {vehicle.floors === 2
                    ? floor === 1
                      ? "Tầng dưới (A)"
                      : "Tầng trên (B)"
                    : "Sơ đồ ghế"}
                </span>
                <span className="text-[11px] text-stone-400">
                  Đầu xe ↑
                </span>
              </div>

              <div
                className="grid gap-2.5"
                style={{
                  gridTemplateColumns: `repeat(${vehicle.cols}, minmax(0, 1fr))`,
                }}
              >
                {Array.from({ length: vehicle.rows }, (_, row) =>
                  Array.from({ length: vehicle.cols }, (_, col) => {
                    const code = seatCodeFor(floor, row, col, vehicle.cols);
                    if (vehicle.disabledSlots.includes(code)) {
                      return (
                        <div
                          key={code}
                          className="flex h-12 items-center justify-center rounded-xl text-[10px] text-stone-300"
                        >
                          ·
                        </div>
                      );
                    }

                    const seat = seatLookup.get(code) || {
                      code,
                      floor,
                      row,
                      col,
                      state: "available" as const,
                    };
                    const isSelected = selectedSeats.includes(code);
                    const clickable = adminMode || seat.state === "available";

                    return (
                      <button
                        key={code}
                        type="button"
                        disabled={!clickable}
                        onClick={() => onSeatClick(seat)}
                        title={
                          seat.customerName
                            ? `${code} - ${seat.customerName} (${seat.customerPhone})`
                            : code
                        }
                        className={`relative flex h-12 flex-col items-center justify-center rounded-xl border text-xs font-semibold transition-colors ${
                          isSelected
                            ? "border-[#8F6B3E] bg-[#8F6B3E] text-white shadow-sm"
                            : adminMode && seat.state !== "available"
                            ? `${STATE_STYLES[seat.state].replace(
                                "cursor-not-allowed",
                                "cursor-pointer hover:opacity-90"
                              )}`
                            : STATE_STYLES[seat.state]
                        }`}
                      >
                        <span>{code}</span>
                        {adminMode && seat.customerName && (
                          <span className="max-w-[90%] truncate text-[9px] font-normal opacity-80">
                            {seat.customerName.split(" ").slice(-1)[0]}
                          </span>
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
