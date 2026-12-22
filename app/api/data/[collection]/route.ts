import { NextResponse } from "next/server";
import { isLoggedIn } from "@/lib/auth";
import { db } from "@/lib/mongodb";
import { ObjectId } from "mongodb";

const allowed = [
  "colonies",
  "eggProductions",
  "expenses",
  "cycles",
  "feeders",
  "feederSchedules",
  "feederLogs",
  "settings",
];

function validFeederSchedule(body: Record<string, unknown>) {
  const feederName = String(body.feederName || "").trim();
  const time = String(body.time || "");
  const motor1Duration = Number(body.motor1Duration);
  const motor2Duration = Number(body.motor2Duration);

  const validTime = /^([01]\d|2[0-3]):[0-5]\d$/.test(time);

  if (!feederName) return false;
  if (!validTime) return false;

  if (
    !Number.isInteger(motor1Duration) ||
    motor1Duration < 1 ||
    motor1Duration > 3600
  ) {
    return false;
  }

  if (
    !Number.isInteger(motor2Duration) ||
    motor2Duration < 1 ||
    motor2Duration > 3600
  ) {
    return false;
  }

  return true;
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ collection: string }> },
) {
  if (!(await isLoggedIn())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { collection } = await params;

  if (!allowed.includes(collection)) {
    return NextResponse.json({ error: "Invalid collection" }, { status: 400 });
  }

  const d = await db();

  const rows = await d
    .collection(collection)
    .find({})
    .sort({ createdAt: -1 })
    .limit(500)
    .toArray();

  return NextResponse.json(rows.map((x) => ({ ...x, _id: String(x._id) })));
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ collection: string }> },
) {
  if (!(await isLoggedIn())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { collection } = await params;

  if (!allowed.includes(collection)) {
    return NextResponse.json({ error: "Invalid collection" }, { status: 400 });
  }

  try {
    const body = await req.json();
    const d = await db();
    const now = new Date();

    const active = await d.collection("cycles").findOne({
      status: "active",
    });

    if (["eggProductions", "expenses"].includes(collection) && !active) {
      return NextResponse.json(
        { error: "Tidak ada siklus aktif." },
        { status: 409 },
      );
    }

    if (collection === "eggProductions") {
      const date = String(body.date || "");
      const colonyName = String(body.colonyName || "").trim();
      const count = Number(body.count);

      if (!date || !colonyName || !Number.isFinite(count) || count < 0) {
        return NextResponse.json(
          { error: "Tanggal, koloni, dan jumlah telur harus valid." },
          { status: 400 },
        );
      }

      const cycleId = String(active!._id);
      const cycleName = active!.name;

      const existing = await d.collection(collection).findOne({
        cycleId,
        date,
        colonyName,
      });

      if (existing) {
        await d.collection(collection).updateOne(
          { _id: existing._id },
          {
            $set: {
              count,
              updatedAt: now,
            },
          },
        );

        return NextResponse.json({
          ok: true,
          updated: true,
          id: String(existing._id),
          message: "Catatan produksi sebelumnya diperbarui.",
        });
      }

      const result = await d.collection(collection).insertOne({
        date,
        colonyName,
        count,
        cycleId,
        cycleName,
        createdAt: now,
      });

      return NextResponse.json({
        ok: true,
        updated: false,
        id: String(result.insertedId),
        message: "Catatan produksi berhasil disimpan.",
      });
    }

    if (collection === "expenses" && !body.cycleId && active) {
      body.cycleId = String(active._id);
      body.cycleName = active.name;
    }

    if (collection === "colonies") {
      body.active = true;
      body.males = Number(body.males || 0);
      body.females = Number(body.females || 0);
    }

    if (collection === "expenses") {
      body.amount = Number(body.amount || 0);
    }

    if (collection === "feederSchedules") {
      if (!validFeederSchedule(body)) {
        return NextResponse.json(
          {
            error:
              "Nama jadwal, waktu, dan durasi kedua motor harus valid. Durasi harus 1–3600 detik.",
          },
          { status: 400 },
        );
      }

      body.feederName = String(body.feederName).trim();
      body.time = String(body.time);
      body.enabled = body.enabled === true || body.enabled === "true";
      body.motor1Duration = Number(body.motor1Duration);
      body.motor2Duration = Number(body.motor2Duration);
    }

    body.createdAt = now;

    const result = await d.collection(collection).insertOne(body);

    return NextResponse.json({
      ok: true,
      id: String(result.insertedId),
    });
  } catch (error) {
    console.error("POST data error:", error);

    return NextResponse.json({ error: "Data tidak valid" }, { status: 400 });
  }
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ collection: string }> },
) {
  if (!(await isLoggedIn())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { collection } = await params;

  if (collection !== "eggProductions" && collection !== "feederSchedules") {
    return NextResponse.json(
      { error: "Edit tidak diizinkan untuk collection ini." },
      { status: 400 },
    );
  }

  try {
    const body = await req.json();

    if (collection === "feederSchedules") {
      const { _id } = body;

      if (!_id || !ObjectId.isValid(_id)) {
        return NextResponse.json(
          { error: "ID jadwal tidak valid." },
          { status: 400 },
        );
      }

      if (!validFeederSchedule(body)) {
        return NextResponse.json(
          {
            error:
              "Nama jadwal, waktu, dan durasi kedua motor harus valid. Durasi harus 1–3600 detik.",
          },
          { status: 400 },
        );
      }

      const d = await db();
      const id = new ObjectId(_id);

      const existing = await d.collection(collection).findOne({
        _id: id,
      });

      if (!existing) {
        return NextResponse.json(
          { error: "Jadwal tidak ditemukan." },
          { status: 404 },
        );
      }

      await d.collection(collection).updateOne(
        { _id: id },
        {
          $set: {
            feederName: String(body.feederName).trim(),
            time: String(body.time),
            enabled: body.enabled === true || body.enabled === "true",
            motor1Duration: Number(body.motor1Duration),
            motor2Duration: Number(body.motor2Duration),
            updatedAt: new Date(),
          },
        },
      );

      return NextResponse.json({
        ok: true,
        message: "Jadwal berhasil diperbarui.",
      });
    }

    const { _id, date, colonyName, count } = body;

    if (!_id || !ObjectId.isValid(_id)) {
      return NextResponse.json(
        { error: "ID catatan tidak valid." },
        { status: 400 },
      );
    }

    if (
      !date ||
      !colonyName ||
      !Number.isFinite(Number(count)) ||
      Number(count) < 0
    ) {
      return NextResponse.json(
        { error: "Tanggal, koloni, dan jumlah telur harus valid." },
        { status: 400 },
      );
    }

    const d = await db();
    const id = new ObjectId(_id);

    const existing = await d.collection(collection).findOne({
      _id: id,
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Catatan produksi tidak ditemukan." },
        { status: 404 },
      );
    }

    const duplicate = await d.collection(collection).findOne({
      _id: { $ne: id },
      cycleId: existing.cycleId,
      date,
      colonyName: String(colonyName).trim(),
    });

    if (duplicate) {
      return NextResponse.json(
        {
          error:
            "Tanggal dan koloni tersebut sudah memiliki catatan produksi dalam siklus yang sama.",
        },
        { status: 409 },
      );
    }

    await d.collection(collection).updateOne(
      { _id: id },
      {
        $set: {
          date,
          colonyName: String(colonyName).trim(),
          count: Number(count),
          updatedAt: new Date(),
        },
      },
    );

    return NextResponse.json({
      ok: true,
      message: "Catatan produksi berhasil diperbarui.",
    });
  } catch (error) {
    console.error("PATCH data error:", error);

    return NextResponse.json(
      { error: "Gagal memperbarui data." },
      { status: 500 },
    );
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ collection: string }> },
) {
  if (!(await isLoggedIn())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { collection } = await params;

  if (!allowed.includes(collection)) {
    return NextResponse.json({ error: "Invalid collection" }, { status: 400 });
  }

  try {
    const { _id } = await req.json();

    if (!_id || !ObjectId.isValid(_id)) {
      return NextResponse.json({ error: "ID tidak valid" }, { status: 400 });
    }

    const d = await db();

    await d.collection(collection).deleteOne({
      _id: new ObjectId(_id),
    });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "ID tidak valid" }, { status: 400 });
  }
}
