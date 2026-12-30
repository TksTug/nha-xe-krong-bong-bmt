import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { readDbRaw, withDbLock, writeDbRaw } from "@/lib/db";
import type { Route } from "@/lib/types";

export async function POST(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Cần đăng nhập quản trị." }, { status: 401 });
  }
  try {
    const body = (await req.json()) as Partial<Route>;
    const saved = await withDbLock(async () => {
      const db = await readDbRaw();
      const id = body.id || `route-${Date.now()}`;
      const route: Route = {
        id,
        name: body.name || `${body.origin || ""} → ${body.destination || ""}`.trim() || "Tuyến mới",
        origin: body.origin || "",
        destination: body.destination || "",
        basePrice: Number(body.basePrice) || 0,
        stops: Array.isArray(body.stops)
          ? body.stops.map((s, idx) => ({
              id: s.id || `stop-${Date.now()}-${idx}`,
              name: s.name || `Điểm dừng ${idx + 1}`,
              offsetMinutes: Number(s.offsetMinutes) || 0,
              priceFromOrigin: Number(s.priceFromOrigin) || 0,
            }))
          : [],
      };

      const idx = db.routes.findIndex((r) => r.id === id);
      if (idx >= 0) db.routes[idx] = route;
      else db.routes.push(route);

      await writeDbRaw(db);
      return route;
    });
    return NextResponse.json({ route: saved });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi lưu tuyến đường" },
      { status: 400 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Cần đăng nhập quản trị." }, { status: 401 });
  }
  const id = req.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Thiếu id tuyến" }, { status: 400 });

  await withDbLock(async () => {
    const db = await readDbRaw();
    db.routes = db.routes.filter((r) => r.id !== id);
    await writeDbRaw(db);
  });

  return NextResponse.json({ ok: true });
}
