"use client";

import { useEffect, useState } from "react";
import { Wheat, Power, HandHelping, LoaderCircle } from "lucide-react";
import { useMqttTelemetry } from "@/lib/mqtt/useMqttTelemetry";
import { publishMqttCommand } from "@/lib/mqtt/client";

const FEEDER_CALIBRATION = {
  1: {
    emptyDistance: 30,
    fullDistance: 5,
  },
  2: {
    emptyDistance: 30,
    fullDistance: 5,
  },
} as const;

function calculateFeedPercentage(
  distance: number,
  emptyDistance: number,
  fullDistance: number,
) {
  if (!Number.isFinite(distance) || distance <= 0) {
    return null;
  }

  const percentage =
    ((emptyDistance - distance) / (emptyDistance - fullDistance)) * 100;

  return Math.round(Math.max(0, Math.min(100, percentage)));
}

type PendingCommand = {
  requestId: string;
  command: "start" | "stop";
};

function createRequestId() {
  return `web-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export default function AutomaticFeederPanel() {
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [manualActive, setManualActive] = useState(false);
  const [pendingCommand, setPendingCommand] = useState<PendingCommand | null>(
    null,
  );

  const { connected, device, sensors, lastAck } = useMqttTelemetry();

  const handleFeed = () => {
    if (loading || pendingCommand) return;

    setMessage("");

    if (!manualActive) {
      if (device?.status !== "online") {
        setMessage("Perangkat ESP32 sedang offline.");
        return;
      }

      if (!connected) {
        setMessage("Koneksi MQTT website belum terhubung.");
        return;
      }

      const requestId = createRequestId();

      const sent = publishMqttCommand("start", requestId);

      if (!sent) {
        setMessage("Gagal mengirim perintah mulai.");
        return;
      }

      setPendingCommand({
        requestId,
        command: "start",
      });

      setLoading(true);
      setMessage("Perintah mulai dikirim. Menunggu konfirmasi ESP32.");

      return;
    }

    // Hentikan heartbeat segera setelah pengguna meminta STOP.
    setManualActive(false);

    const requestId = createRequestId();

    const sent = publishMqttCommand("stop", requestId);

    if (!sent) {
      setMessage(
        "Perintah berhenti tidak terkirim. Pengaman heartbeat ESP32 akan menghentikan motor.",
      );
      return;
    }

    setPendingCommand({
      requestId,
      command: "stop",
    });

    setLoading(true);
    setMessage("Perintah berhenti dikirim. Menunggu konfirmasi ESP32.");
  };

  useEffect(() => {
    if (!pendingCommand || !lastAck) return;

    if (lastAck.requestId !== pendingCommand.requestId) return;

    if (lastAck.command !== pendingCommand.command) return;

    setLoading(false);
    setPendingCommand(null);

    if (pendingCommand.command === "start" && lastAck.status === "started") {
      setManualActive(true);
      setMessage(lastAck.message || "Motor berhasil dijalankan.");
      return;
    }

    if (pendingCommand.command === "stop" && lastAck.status === "stopped") {
      setManualActive(false);
      setMessage(lastAck.message || "Motor berhasil dihentikan.");
      return;
    }

    setManualActive(false);
    setMessage(lastAck.message || "Perintah ditolak oleh perangkat ESP32.");
  }, [lastAck, pendingCommand]);

  useEffect(() => {
    if (!pendingCommand) return;

    const timeout = setTimeout(() => {
      setLoading(false);
      setPendingCommand(null);
      setManualActive(false);

      setMessage(
        pendingCommand.command === "start"
          ? "Tidak ada konfirmasi START dari ESP32. Perangkat akan menghentikan sesi secara otomatis jika heartbeat tidak diterima."
          : "Tidak ada konfirmasi STOP dari ESP32. Periksa status perangkat.",
      );
    }, 3000);

    return () => clearTimeout(timeout);
  }, [pendingCommand]);

  // Heartbeat setiap 1,5 detik.
  // Sesi website otomatis dihentikan sebelum batas 10 detik.
  useEffect(() => {
    if (!manualActive) return;

    const heartbeatInterval = setInterval(() => {
      const sent = publishMqttCommand("heartbeat");

      if (!sent) {
        setManualActive(false);
        setMessage(
          "Koneksi MQTT terputus. Pengaman perangkat akan menghentikan motor.",
        );
      }
    }, 1500);

    const safetyTimeout = setTimeout(() => {
      setManualActive(false);

      const requestId = createRequestId();

      const sent = publishMqttCommand("stop", requestId);

      if (sent) {
        setPendingCommand({
          requestId,
          command: "stop",
        });

        setLoading(true);
        setMessage(
          "Batas waktu manual tercapai. Menunggu konfirmasi penghentian motor.",
        );
      } else {
        setMessage(
          "Batas waktu manual tercapai. Pengaman internal ESP32 akan menghentikan motor.",
        );
      }
    }, 9500);

    return () => {
      clearInterval(heartbeatInterval);
      clearTimeout(safetyTimeout);
    };
  }, [manualActive]);

  return (
    <div className="space-y-6">
      {/* HEADER */}
      <header>
        <div className="flex items-center gap-3">
          <span className="rounded-xl bg-orange-50 p-3 text-orange-700">
            <Wheat size={24} />
          </span>

          <div>
            <h2 className="text-2xl font-bold text-brand-900">
              Automatic Feeder
            </h2>

            <p className="mt-1 text-sm text-stone-500">
              Pantau sisa pakan dan riwayat pemberian pakan.
            </p>
          </div>
        </div>
      </header>

      {/* STATUS PERANGKAT */}
      <section className="rounded-2xl border border-brand-100 bg-white p-5 shadow-soft">
        <div className="flex items-center gap-3">
          <span
            className={`rounded-xl p-3 ${
              device?.status === "online"
                ? "bg-green-50 text-green-600"
                : "bg-stone-100 text-stone-500"
            }`}
          >
            <Power size={22} />
          </span>

          <div>
            <h3 className="font-semibold text-brand-900">Status Perangkat</h3>

            <div className="mt-1 flex items-center gap-2">
              <span
                className={`h-2 w-2 rounded-full ${
                  device?.status === "online" ? "bg-green-500" : "bg-stone-400"
                }`}
              />

              <p className="text-sm text-stone-500">
                {device
                  ? device.status === "online"
                    ? "Terhubung"
                    : "Offline"
                  : "Menunggu data perangkat"}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* PEMBERIAN PAKAN MANUAL */}
      <section className="rounded-2xl border border-brand-100 bg-white p-5 shadow-soft">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h3 className="font-semibold text-brand-900">
              Pemberian Pakan Manual
            </h3>

            <p className="mt-1 text-sm text-stone-500">
              Jalankan pemberian pakan langsung melalui website.
            </p>
          </div>

          <button
            type="button"
            onClick={handleFeed}
            disabled={
              loading ||
              pendingCommand !== null ||
              (!manualActive && (!connected || device?.status !== "online"))
            }
            title={manualActive ? "Berhenti" : "Mulai"}
            className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-white transition disabled:cursor-not-allowed disabled:opacity-60 ${
              manualActive
                ? "bg-red-600 hover:bg-red-700"
                : "bg-orange-600 hover:bg-orange-700"
            }`}
          >
            {loading ? (
              <LoaderCircle size={18} className="animate-spin" />
            ) : manualActive ? (
              <Power size={18} />
            ) : (
              <HandHelping size={18} />
            )}

            {loading ? "Memproses..." : manualActive ? "Berhenti" : "Mulai"}

            {manualActive ? "Berhenti" : "Mulai"}
          </button>
        </div>

        {message && (
          <p className="mt-3 rounded-xl bg-orange-50 p-3 text-sm text-orange-700">
            {message}
          </p>
        )}
      </section>

      {/* SISA PAKAN */}
      {/* MONITORING SISA PAKAN */}
      <div className="grid gap-4 sm:grid-cols-2">
        {[1, 2].map((wadah) => {
          const distance = wadah === 1 ? sensors?.sensor1 : sensors?.sensor2;

          const calibration =
            FEEDER_CALIBRATION[wadah as keyof typeof FEEDER_CALIBRATION];

          const percentage =
            typeof distance === "number"
              ? calculateFeedPercentage(
                  distance,
                  calibration.emptyDistance,
                  calibration.fullDistance,
                )
              : null;

          const category =
            percentage === null
              ? {
                  label: "Sensor tidak tersedia",
                  color: "text-stone-500",
                  bar: "bg-stone-400",
                  background: "bg-stone-100",
                }
              : percentage >= 70
                ? {
                    label: "Pakan banyak",
                    color: "text-green-700",
                    bar: "bg-green-500",
                    background: "bg-green-50",
                  }
                : percentage >= 30
                  ? {
                      label: "Pakan sedang",
                      color: "text-amber-700",
                      bar: "bg-amber-500",
                      background: "bg-amber-50",
                    }
                  : percentage > 0
                    ? {
                        label: "Pakan hampir habis",
                        color: "text-red-700",
                        bar: "bg-red-500",
                        background: "bg-red-50",
                      }
                    : {
                        label: "Wadah kosong",
                        color: "text-red-700",
                        bar: "bg-red-500",
                        background: "bg-red-50",
                      };

          return (
            <section
              key={wadah}
              className="rounded-2xl border border-brand-100 bg-white p-5 shadow-soft"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-brand-900">Wadah {wadah}</h3>

                <span className="rounded-xl bg-orange-50 p-2 text-orange-700">
                  <Wheat size={20} />
                </span>
              </div>

              <p className="mt-5 text-sm text-stone-500">Sisa pakan</p>

              <p className={`mt-1 text-3xl font-bold ${category.color}`}>
                {percentage !== null ? `${percentage}%` : "--"}
              </p>

              <div className="mt-3 h-3 w-full overflow-hidden rounded-full bg-stone-100">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${category.bar}`}
                  style={{
                    width: `${percentage ?? 0}%`,
                  }}
                />
              </div>

              <p className={`mt-3 text-xs font-medium ${category.color}`}>
                {category.label}
              </p>

              <p className="mt-1 text-xs text-stone-400">
                {percentage !== null
                  ? `Jarak sensor: ${distance} cm`
                  : "Periksa sensor dan koneksinya"}
              </p>
            </section>
          );
        })}
      </div>

      {/* RIWAYAT PEMBERIAN PAKAN */}
      <section className="rounded-2xl border border-brand-100 bg-white p-5 shadow-soft">
        <h3 className="font-semibold text-brand-900">
          Riwayat Pemberian Pakan
        </h3>

        <p className="mt-1 text-sm text-stone-500">
          Catatan pemberian pakan dari automatic feeder.
        </p>

        <div className="mt-5 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-stone-200 text-left text-stone-500">
                <th className="py-3 pr-4">Tanggal</th>
                <th className="py-3 pr-4">Waktu</th>
                <th className="py-3 pr-4">Wadah</th>
                <th className="py-3 text-right">Jumlah</th>
              </tr>
            </thead>

            <tbody>
              <tr>
                <td colSpan={4} className="py-6 text-center text-stone-400">
                  Riwayat pemberian pakan akan ditampilkan di sini.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
