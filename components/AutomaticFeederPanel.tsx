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

type FeedingHistory = {
  id: string;
  feederName: string;
  source: "automatic" | "physical" | "website";
  scheduleId: string | null;
  startedAt: string;
  completedAt: string;
  motor1Duration: number;
  motor2Duration: number;
  status: "completed" | "interrupted";
};

function createRequestId() {
  return `web-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function formatDate(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "-";
  }

  return date.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatTime(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "-";
  }

  return date.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function getSourceLabel(source: FeedingHistory["source"]) {
  switch (source) {
    case "automatic":
      return "Otomatis";
    case "physical":
      return "Tombol fisik";
    case "website":
      return "Website";
    default:
      return source;
  }
}

export default function AutomaticFeederPanel() {
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [manualActive, setManualActive] = useState(false);
  const [pendingCommand, setPendingCommand] = useState<PendingCommand | null>(
    null,
  );

  const [history, setHistory] = useState<FeedingHistory[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState("");

  const { connected, device, sensors, lastAck } = useMqttTelemetry();

  // ======================================
  // AMBIL RIWAYAT PEMBERIAN PAKAN
  // ======================================

  useEffect(() => {
    let active = true;

    const fetchHistory = async () => {
      try {
        const response = await fetch("/api/device/history", {
          method: "GET",
          cache: "no-store",
        });

        if (!response.ok) {
          throw new Error(
            response.status === 401
              ? "Sesi login berakhir. Silakan login kembali."
              : "Gagal mengambil riwayat pemberian pakan.",
          );
        }

        const data = await response.json();

        if (!active) return;

        setHistory(Array.isArray(data.history) ? data.history : []);

        setHistoryError("");
      } catch (error) {
        if (!active) return;

        setHistoryError(
          error instanceof Error
            ? error.message
            : "Terjadi kesalahan saat mengambil riwayat.",
        );
      } finally {
        if (active) {
          setHistoryLoading(false);
        }
      }
    };

    fetchHistory();

    // Perbarui riwayat setiap 15 detik.
    const interval = setInterval(fetchHistory, 15000);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  // ======================================
  // KONTROL PAKAN MANUAL
  // ======================================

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

  // ======================================
  // KONFIRMASI MQTT
  // ======================================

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

  // ======================================
  // TIMEOUT PERINTAH MQTT
  // ======================================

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

  // ======================================
  // HEARTBEAT MANUAL
  // ======================================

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

  // ======================================
  // TAMPILAN
  // ======================================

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
          </button>
        </div>

        {message && (
          <p className="mt-3 rounded-xl bg-orange-50 p-3 text-sm text-orange-700">
            {message}
          </p>
        )}
      </section>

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
                }
              : percentage >= 70
                ? {
                    label: "Pakan banyak",
                    color: "text-green-700",
                    bar: "bg-green-500",
                  }
                : percentage >= 30
                  ? {
                      label: "Pakan sedang",
                      color: "text-amber-700",
                      bar: "bg-amber-500",
                    }
                  : percentage > 0
                    ? {
                        label: "Pakan hampir habis",
                        color: "text-red-700",
                        bar: "bg-red-500",
                      }
                    : {
                        label: "Wadah kosong",
                        color: "text-red-700",
                        bar: "bg-red-500",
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
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-semibold text-brand-900">
              Riwayat Pemberian Pakan
            </h3>

            <p className="mt-1 text-sm text-stone-500">
              Catatan pemberian pakan dari automatic feeder.
            </p>
          </div>

          <span className="text-xs text-stone-400">
            Maksimal 100 catatan terbaru
          </span>
        </div>

        {historyError && (
          <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">
            {historyError}
          </p>
        )}

        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[850px] text-sm">
            <thead>
              <tr className="border-b border-stone-200 text-left text-stone-500">
                <th className="py-3 pr-4">Tanggal</th>
                <th className="py-3 pr-4">Waktu selesai</th>
                <th className="py-3 pr-4">Wadah</th>
                <th className="py-3 pr-4">Sumber</th>
                <th className="py-3 pr-4 text-right">Motor 1</th>
                <th className="py-3 pr-4 text-right">Motor 2</th>
                <th className="py-3 text-center">Status</th>
              </tr>
            </thead>

            <tbody>
              {historyLoading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-stone-400">
                    <span className="inline-flex items-center gap-2">
                      <LoaderCircle size={16} className="animate-spin" />
                      Memuat riwayat...
                    </span>
                  </td>
                </tr>
              ) : history.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-stone-400">
                    Belum ada riwayat pemberian pakan.
                  </td>
                </tr>
              ) : (
                history.map((item) => (
                  <tr
                    key={item.id}
                    className="border-b border-stone-100 last:border-0"
                  >
                    <td className="py-3 pr-4 whitespace-nowrap">
                      {formatDate(item.completedAt)}
                    </td>

                    <td className="py-3 pr-4 whitespace-nowrap">
                      {formatTime(item.completedAt)}
                    </td>

                    <td className="py-3 pr-4">{item.feederName || "-"}</td>

                    <td className="py-3 pr-4 whitespace-nowrap">
                      {getSourceLabel(item.source)}
                    </td>

                    <td className="py-3 pr-4 text-right whitespace-nowrap">
                      {item.motor1Duration} detik
                    </td>

                    <td className="py-3 pr-4 text-right whitespace-nowrap">
                      {item.motor2Duration} detik
                    </td>

                    <td className="py-3 text-center">
                      <span
                        className={`inline-flex rounded-full px-3 py-1 text-xs font-medium ${
                          item.status === "completed"
                            ? "bg-green-50 text-green-700"
                            : "bg-red-50 text-red-700"
                        }`}
                      >
                        {item.status === "completed" ? "Selesai" : "Terhenti"}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
