import type { CompanySettings, Route, RouteStop } from "./types";

export function formatVND(amount: number): string {
  return new Intl.NumberFormat("vi-VN").format(Math.round(amount)) + "đ";
}

export function addMinutesToTime(
  departureDate: string,
  departureTime: string,
  offsetMinutes: number
): string {
  const [y, m, d] = departureDate.split("-").map(Number);
  const [hh, mm] = departureTime.split(":").map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1, hh || 0, mm || 0);
  dt.setMinutes(dt.getMinutes() + offsetMinutes);
  const outH = String(dt.getHours()).padStart(2, "0");
  const outM = String(dt.getMinutes()).padStart(2, "0");
  return `${outH}:${outM}`;
}

export function formatDateVN(dateStr: string): string {
  if (!dateStr) return "";
  const [y, m, d] = dateStr.split("-");
  if (!y || !m || !d) return dateStr;
  return `${d}/${m}/${y}`;
}

export function calculateSegmentPrice(
  route: Route,
  pickupStop: RouteStop,
  dropoffStop: RouteStop
): number {
  const diff = dropoffStop.priceFromOrigin - pickupStop.priceFromOrigin;
  if (diff > 0) return diff;
  return Math.max(dropoffStop.priceFromOrigin, route.basePrice);
}

export function calculateDeposit(
  totalPrice: number,
  seatCount: number,
  settings: CompanySettings
): number {
  if (settings.depositType === "percent") {
    return Math.round(((totalPrice * settings.depositValue) / 100) / 1000) * 1000;
  }
  return Math.min(totalPrice, settings.depositValue * Math.max(1, seatCount));
}

export function buildVietQrUrl(
  settings: CompanySettings,
  amount: number,
  content: string
): string {
  const bank = encodeURIComponent(settings.bankCode || "MB");
  const acc = encodeURIComponent(settings.bankAccountNumber || "0000000000");
  const name = encodeURIComponent(settings.bankAccountName || settings.name);
  const info = encodeURIComponent(content);
  return `https://img.vietqr.io/image/${bank}-${acc}-compact2.png?amount=${Math.round(
    amount
  )}&addInfo=${info}&accountName=${name}`;
}

export function seatCodeFor(floor: number, row: number, col: number, cols: number): string {
  const prefix = floor === 1 ? "A" : "B";
  const num = row * cols + col + 1;
  return `${prefix}${num}`;
}

export function statusLabel(status: string): string {
  switch (status) {
    case "pending_deposit":
      return "Chờ cọc";
    case "deposited":
      return "Đã cọc";
    case "paid":
      return "Đã thanh toán";
    case "checked_in":
      return "Đã lên xe";
    case "cancelled":
      return "Đã hủy";
    default:
      return status;
  }
}

export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDaysISO(baseISO: string, days: number): string {
  const [y, m, d] = baseISO.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + days);
  const ny = dt.getFullYear();
  const nm = String(dt.getMonth() + 1).padStart(2, "0");
  const nd = String(dt.getDate()).padStart(2, "0");
  return `${ny}-${nm}-${nd}`;
}
