"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bus, Menu, Phone, X } from "lucide-react";
import { useState } from "react";
import type { CompanySettings } from "@/lib/types";

export function Navbar({ settings }: { settings: CompanySettings | null }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const navItems = [
    { href: "/", label: "Xe theo tuyến" },
    { href: "/dich-vu", label: "Xe dịch vụ" },
    { href: "/tra-cuu", label: "Tra cứu vé" },
  ];

  const brandName = settings?.name || "Nhà Xe";
  const hotline = settings?.hotlineRoute || "";

  return (
    <header className="glass-nav sticky top-0 z-40">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-3">
          {settings?.logoUrl ? (
            <img
              src={settings.logoUrl}
              alt={brandName}
              className="h-9 w-9 rounded-lg object-cover border border-stone-200"
            />
          ) : (
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#1C1917] text-[#E5C687] shadow-sm">
              <Bus className="h-5 w-5" />
            </div>
          )}
          <div className="leading-tight">
            <div className="font-display text-lg font-semibold tracking-tight text-stone-900 sm:text-xl">
              {brandName}
            </div>
            <div className="hidden text-[11px] tracking-wide text-stone-500 sm:block">
              {settings?.slogan || "Đặt vé trực tuyến"}
            </div>
          </div>
        </Link>

        <nav className="hidden items-center gap-1 md:flex">
          {navItems.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
                  active
                    ? "bg-stone-900 text-white"
                    : "text-stone-600 hover:bg-stone-200/60 hover:text-stone-900"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          {hotline && (
            <a
              href={`tel:${hotline.replace(/\s+/g, "")}`}
              className="hidden items-center gap-1.5 rounded-full border border-[#D8C7AE] bg-[#F5EFE6] px-3.5 py-1.5 text-xs font-semibold text-[#755630] transition-colors hover:bg-[#EDE2D2] sm:flex"
            >
              <Phone className="h-3.5 w-3.5" />
              {hotline}
            </a>
          )}
          <button
            type="button"
            onClick={() => setOpen(!open)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-700 md:hidden"
            aria-label="Mở menu"
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {open && (
        <div className="border-t border-stone-200 bg-white px-4 py-3 md:hidden">
          <div className="flex flex-col gap-1">
            {navItems.map((item) => {
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className={`rounded-lg px-3 py-2.5 text-sm font-medium ${
                    active
                      ? "bg-stone-900 text-white"
                      : "text-stone-700 hover:bg-stone-100"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
            {hotline && (
              <a
                href={`tel:${hotline.replace(/\s+/g, "")}`}
                className="mt-2 flex items-center justify-center gap-2 rounded-lg bg-[#8F6B3E] px-3 py-2.5 text-sm font-medium text-white"
              >
                <Phone className="h-4 w-4" />
                Gọi tổng đài: {hotline}
              </a>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
