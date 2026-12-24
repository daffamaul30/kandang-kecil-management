import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { db } from "@/lib/mongodb";
import { isLoggedIn } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// ======================================
// AUTENTIKASI ESP32
// ======================================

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

// ======================================
// POST: SIMPAN RIWAYAT DARI ESP32
// ======================================

export async function POST(req: Request) {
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
    const body = await req.json();

    const {
      feederName,
      source,
      scheduleId,
      startedAt,
      completedAt,
      motor1Duration,
      motor2Duration,
      status,
    } = body;

    // Validasi nama wadah.
    if (
      typeof feederName !== "string" ||
      !feederName.trim() ||
      feederName.length > 100
    ) {
      return NextResponse.json(
        { error: "Invalid feederName." },
        { status: 400 },
      );
    }

    // Validasi sumber proses.
    const validSources = ["automatic", "physical", "website"];

    if (!validSources.includes(source)) {
      return NextResponse.json(
        { error: "Invalid feeding source." },
        { status: 400 },
      );
    }

    // Validasi status proses.
    const validStatuses = ["completed", "interrupted"];

    if (!validStatuses.includes(status)) {
      return NextResponse.json(
        { error: "Invalid feeding status." },
        { status: 400 },
      );
    }

    // Validasi timestamp Unix dalam detik.
    if (
      !Number.isSafeInteger(startedAt) ||
      !Number.isSafeInteger(completedAt) ||
      startedAt <= 0 ||
      completedAt < startedAt
    ) {
      return NextResponse.json(
        { error: "Invalid feeding timestamps." },
        { status: 400 },
      );
    }

    // Validasi durasi motor.
    if (
      !Number.isSafeInteger(motor1Duration) ||
      !Number.isSafeInteger(motor2Duration) ||
      motor1Duration < 0 ||
      motor2Duration < 0 ||
      motor1Duration > 86400 ||
      motor2Duration > 86400
    ) {
      return NextResponse.json(
        { error: "Invalid motor duration." },
        { status: 400 },
      );
    }

    if (
      scheduleId !== undefined &&
      scheduleId !== null &&
      typeof scheduleId !== "string"
    ) {
      return NextResponse.json(
        { error: "Invalid scheduleId." },
        { status: 400 },
      );
    }

    const database = await db();

    const history = {
      feederName: feederName.trim(),
      source,
      scheduleId: scheduleId || null,

      startedAt: new Date(startedAt * 1000),
      completedAt: new Date(completedAt * 1000),

      motor1Duration,
      motor2Duration,

      status,
      createdAt: new Date(),
    };

    const result = await database
      .collection("feederHistory")
      .insertOne(history);

    return NextResponse.json(
      {
        success: true,
        message: "Feeding history saved.",
        id: result.insertedId.toString(),
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("ESP32 feeding history POST error:", error);

    return NextResponse.json(
      { error: "Failed to save feeding history." },
      { status: 500 },
    );
  }
}

// ======================================
// GET: AMBIL RIWAYAT UNTUK DASHBOARD
// ======================================

export async function GET() {
  try {
    const loggedIn = await isLoggedIn();

    if (!loggedIn) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const database = await db();

    const history = await database
      .collection("feederHistory")
      .find({})
      .sort({ completedAt: -1 })
      .limit(100)
      .toArray();

    const result = history.map((item) => ({
      id: item._id.toString(),
      feederName: item.feederName,
      source: item.source,
      scheduleId: item.scheduleId ?? null,
      startedAt: item.startedAt,
      completedAt: item.completedAt,
      motor1Duration: item.motor1Duration,
      motor2Duration: item.motor2Duration,
      status: item.status,
    }));

    return NextResponse.json(
      {
        success: true,
        count: result.length,
        history: result,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      },
    );
  } catch (error) {
    console.error("Feeding history GET error:", error);

    return NextResponse.json(
      { error: "Failed to retrieve feeding history." },
      { status: 500 },
    );
  }
}
