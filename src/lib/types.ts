export type DepositType = "percent" | "fixed";

export interface CompanySettings {
  name: string;
  slogan: string;
  hotlineRoute: string;
  hotlineCharter: string;
  zaloUrl: string;
  facebookUrl: string;
  address: string;
  workingHours: string;
  logoUrl: string;
  heroImageUrl: string;
  aboutText: string;
  depositType: DepositType;
  depositValue: number;
  holdMinutes: number;
  bankCode: string;
  bankName: string;
  bankAccountNumber: string;
  bankAccountName: string;
  cancelPolicyText: string;
}

export interface Vehicle {
  id: string;
  name: string;
  plateNumber: string;
  type: "limousine" | "sleeper" | "seater";
  typeLabel: string;
  floors: number;
  rows: number;
  cols: number;
  /** Seat codes that are aisles / unavailable slots in the grid */
  disabledSlots: string[];
  /** Custom seat label override optional; default A1.. / B1.. */
  imageUrl: string;
  amenities: string[];
  availableForRoute: boolean;
  availableForCharter: boolean;
  charterDescription: string;
}

export interface RouteStop {
  id: string;
  name: string;
  /** Minutes after trip departure */
  offsetMinutes: number;
  /** Price from route origin to this stop (VND) */
  priceFromOrigin: number;
}

export interface Route {
  id: string;
  name: string;
  origin: string;
  destination: string;
  basePrice: number;
  stops: RouteStop[];
}

export interface Trip {
  id: string;
  routeId: string;
  vehicleId: string;
  departureDate: string; // YYYY-MM-DD
  departureTime: string; // HH:mm
  driverName: string;
  assistantName: string;
  note: string;
  /** Seats manually blocked by admin */
  blockedSeats: string[];
}

export type BookingSource = "online" | "hotline";
export type BookingStatus =
  | "pending_deposit"
  | "deposited"
  | "paid"
  | "checked_in"
  | "cancelled";

export interface Booking {
  id: string;
  code: string;
  tripId: string;
  seats: string[];
  customerName: string;
  customerPhone: string;
  pickupStopId: string;
  dropoffStopId: string;
  pickupStopName: string;
  dropoffStopName: string;
  estimatedArrivalTime: string;
  totalPrice: number;
  depositAmount: number;
  paidAmount: number;
  source: BookingSource;
  status: BookingStatus;
  holdExpiresAt: string | null;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export type ParcelStatus = "received" | "in_transit" | "delivered";

export interface Parcel {
  id: string;
  code: string;
  tripId: string;
  senderName: string;
  senderPhone: string;
  receiverName: string;
  receiverPhone: string;
  description: string;
  fee: number;
  paidBy: "sender" | "receiver";
  isPaid: boolean;
  status: ParcelStatus;
  createdAt: string;
}

export interface Expense {
  id: string;
  tripId: string;
  category: "fuel_charge" | "driver_salary" | "toll_station" | "other";
  categoryLabel: string;
  amount: number;
  note: string;
  date: string;
  createdAt: string;
}

export interface Database {
  settings: CompanySettings;
  vehicles: Vehicle[];
  routes: Route[];
  trips: Trip[];
  bookings: Booking[];
  parcels?: Parcel[];
  expenses?: Expense[];
}

export type SeatState =
  | "available"
  | "holding"
  | "deposited"
  | "paid"
  | "checked_in"
  | "blocked";

export interface SeatInfo {
  code: string;
  floor: number;
  row: number;
  col: number;
  state: SeatState;
  bookingId?: string;
  bookingCode?: string;
  customerName?: string;
  customerPhone?: string;
  holdExpiresAt?: string | null;
  paidAmount?: number;
  totalPrice?: number;
  source?: BookingSource;
  dropoffStopName?: string;
}
