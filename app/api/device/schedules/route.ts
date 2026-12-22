import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { db } from "@/lib/mongodb";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function isValidDevice(req: Request): boolean {
  const configuredToken = process.env.ESP32_DEVICE_TOKEN;
  const receivedToken = req.headers.get("x-device-token");

  if (!configuredToken || !receivedToken) {
    return false;
  }

  const expected = Buffer.from(configuredToken);
  const received = Buffer.from(receivedToken);

  if (expected.length !== received.length) {
    return false;
  }

  return timingSafeEqual(expected, received);
}

export async function GET(req: Request) {
  if (!process.env.ESP32_DEVICE_TOKEN) {
    return NextResponse.json(
      { error: "Device authentication is not configured." },
      { status: 503 },
    );
  }

  if (!isValidDevice(req)) {
    return NextResponse.json(
      { error: "Unauthorized device." },
      { status: 401 },
    );
  }

  try {
    const database = await db();

    const schedules = await database
      .collection("feederSchedules")
      .find({
        enabled: { $in: [true, "true"] },
      })
      .sort({ time: 1 })
      .toArray();

    const result = schedules.map((schedule) => ({
      id: String(schedule._id),
      feederName: String(schedule.feederName || ""),
      time: String(schedule.time || ""),
      motor1Duration: Number(schedule.motor1Duration ?? 30),
      motor2Duration: Number(schedule.motor2Duration ?? 45),
    }));

    return NextResponse.json(
      {
        success: true,
        device: "kandang-kecil-esp32",
        timezone: "Asia/Jakarta",
        serverTime: new Date().toISOString(),
        count: result.length,
        schedules: result,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      },
    );
  } catch (error) {
    console.error("ESP32 schedule API error:", error);

    return NextResponse.json(
      { error: "Failed to retrieve feeder schedules." },
      { status: 500 },
    );
  }
}