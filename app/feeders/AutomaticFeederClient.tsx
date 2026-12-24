"use client";

import { useEffect, useState, ReactNode } from "react";
import {
  CalendarClock,
  SlidersHorizontal,
  History,
  Wifi,
  Cpu,
  Radio,
  Signal,
  Clock,
  CheckCircle2,
  XCircle,
  RefreshCw,
} from "lucide-react";
import { useMqttTelemetry } from "@/lib/mqtt/useMqttTelemetry";

type Tab = "schedule" | "settings" | "history" | "device";

type FeedingHistory = {
  _id?: string;
  feederName?: string;
  source: string;
  scheduleId?: string;
  startedAt: string;
  completedAt: string;
  motor1Duration: number;
  motor2Duration: number;
  status: string;
};

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";

  return date.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

function formatTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";

  return date.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function formatDuration(value: number) {
  if (!Number.isFinite(value)) return "-";
  return `${value} detik`;
}

function sourceLabel(source: string) {
  switch (source) {
    case "automatic":
      return "Otomatis";
    case "physical":
      return "Tombol fisik";
    case "website":
      return "Website";
    default:
      return source || "-";
  }
}

export default function AutomaticFeederClient({
  scheduleContent,
  settingsContent,
}: {
  scheduleContent: ReactNode;
  settingsContent: ReactNode;
}) {
  const [activeTab, setActiveTab] = useState<Tab>("schedule");
  const [history, setHistory] = useState<FeedingHistory[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [historyRefresh, setHistoryRefresh] = useState(0);

  const { connected, device, lastSeenAt } = useMqttTelemetry();

  useEffect(() => {
    if (activeTab !== "history") return;

    let active = true;

    const loadHistory = async () => {
      try {
        setHistoryLoading(true);
        setHistoryError("");

        const response = await fetch("/api/device/history", {
          method: "GET",
          cache: "no-store",
        });

        if (!response.ok) {
          if (response.status === 401) {
            throw new Error("Sesi login tidak valid. Silakan login kembali.");
          }

          throw new Error(`Gagal mengambil riwayat (${response.status}).`);
        }

        const result = await response.json();

        const records = Array.isArray(result)
          ? result
          : (result.history ?? result.data ?? []);

        if (!Array.isArray(records)) {
          throw new Error("Format data riwayat tidak sesuai.");
        }

        if (active) {
          setHistory(records);
        }
      } catch (error) {
        if (active) {
          setHistoryError(
            error instanceof Error
              ? error.message
              : "Terjadi kesalahan saat mengambil riwayat.",
          );
        }
      } finally {
        if (active) {
          setHistoryLoading(false);
        }
      }
    };

    loadHistory();

    const interval = setInterval(loadHistory, 15000);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [activeTab, historyRefresh]);

  const tabs = [
    {
      id: "schedule" as Tab,
      label: "Jadwal Pakan",
      icon: CalendarClock,
    },
    {
      id: "settings" as Tab,
      label: "Durasi Pemberian Pakan",
      icon: SlidersHorizontal,
    },
    {
      id: "history" as Tab,
      label: "Riwayat",
      icon: History,
    },
    {
      id: "device" as Tab,
      label: "Perangkat",
      icon: Wifi,
    },
  ];

  const statusBadge = (connected: boolean) => (
    <span
      className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium ${
        connected
          ? "bg-green-50 text-green-700 ring-1 ring-green-200"
          : "bg-stone-100 text-stone-500 ring-1 ring-stone-200"
      }`}
    >
      {connected ? <CheckCircle2 size={14} /> : <XCircle size={14} />}
      {connected ? "Terhubung" : "Belum terhubung"}
    </span>
  );

  const sectionHeading = (title: string, description: string) => (
    <div className="mb-5">
      <h2 className="text-lg font-semibold text-stone-800">{title}</h2>
      <p className="mt-1 text-sm text-stone-500">{description}</p>
    </div>
  );

  const statusRow = (label: string, value: ReactNode) => (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 py-3 last:border-0">
      <span className="text-sm text-stone-500">{label}</span>
      <div className="text-sm font-medium text-stone-700">{value}</div>
    </div>
  );

  return (
    <div className="w-full min-w-0 space-y-6">
      <header>
        <h1 className="text-3xl font-bold text-brand-900">Automatic Feeder</h1>
        <p className="mt-1 text-stone-500">
          Pengaturan dan pengelolaan pemberian pakan otomatis.
        </p>
      </header>

      <div className="w-full min-w-0">
        <div className="flex w-full gap-2 overflow-x-auto rounded-xl bg-stone-100 p-1.5">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const selected = activeTab === tab.id;

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex shrink-0 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium transition-all ${
                  selected
                    ? "bg-white text-orange-700 shadow-sm"
                    : "text-stone-500 hover:bg-white/60 hover:text-stone-800"
                }`}
              >
                <Icon size={17} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="w-full min-w-0">
        {activeTab === "schedule" && (
          <div className="w-full min-w-0 space-y-6">{scheduleContent}</div>
        )}

        {activeTab === "settings" && (
          <div className="w-full min-w-0 space-y-5">{settingsContent}</div>
        )}

        {activeTab === "history" && (
          <div className="w-full min-w-0">
            <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-stone-800">
                  Riwayat Pemberian Pakan
                </h2>
                <p className="mt-1 text-sm text-stone-500">
                  Telusuri seluruh pemberian pakan manual maupun otomatis.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setHistoryRefresh((value) => value + 1)}
                disabled={historyLoading}
                className="inline-flex items-center gap-2 rounded-xl border border-stone-200 bg-white px-4 py-2 text-sm font-medium text-stone-600 transition hover:bg-stone-50 disabled:opacity-50"
              >
                <RefreshCw
                  size={16}
                  className={historyLoading ? "animate-spin" : ""}
                />
                Refresh
              </button>
            </div>

            {historyError && (
              <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                {historyError}
              </div>
            )}

            {historyLoading && history.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-stone-200 bg-white px-6 py-12 text-center">
                <RefreshCw size={25} className="animate-spin text-orange-600" />
                <p className="mt-4 text-sm text-stone-500">
                  Memuat riwayat pemberian pakan...
                </p>
              </div>
            ) : history.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-stone-200 bg-white px-6 py-12 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-50 text-orange-600">
                  <History size={25} />
                </div>

                <h3 className="mt-4 font-semibold text-stone-800">
                  Belum ada riwayat
                </h3>

                <p className="mt-2 max-w-md text-sm leading-relaxed text-stone-500">
                  Riwayat pemberian pakan akan muncul setelah data tersedia.
                </p>
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[950px] text-sm">
                    <thead className="bg-stone-50">
                      <tr className="border-b border-stone-200 text-left text-stone-500">
                        <th className="px-4 py-4 font-medium">Tanggal</th>
                        <th className="px-4 py-4 font-medium">Waktu</th>
                        <th className="px-4 py-4 font-medium">Wadah</th>
                        <th className="px-4 py-4 font-medium">Sumber</th>
                        <th className="px-4 py-4 text-right font-medium">
                          Motor 1
                        </th>
                        <th className="px-4 py-4 text-right font-medium">
                          Motor 2
                        </th>
                        <th className="px-4 py-4 text-center font-medium">
                          Status
                        </th>
                      </tr>
                    </thead>

                    <tbody>
                      {history.map((item, index) => (
                        <tr
                          key={item._id ?? `${item.startedAt}-${index}`}
                          className="border-b border-stone-100 last:border-0 hover:bg-stone-50"
                        >
                          <td className="whitespace-nowrap px-4 py-4 text-stone-700">
                            {formatDate(item.startedAt)}
                          </td>

                          <td className="whitespace-nowrap px-4 py-4 text-stone-700">
                            {formatTime(item.startedAt)}
                          </td>

                          <td className="px-4 py-4 font-medium text-stone-800">
                            {item.feederName || "Automatic Feeder"}
                          </td>

                          <td className="px-4 py-4 text-stone-600">
                            {sourceLabel(item.source)}
                          </td>

                          <td className="whitespace-nowrap px-4 py-4 text-right text-stone-700">
                            {formatDuration(item.motor1Duration)}
                          </td>

                          <td className="whitespace-nowrap px-4 py-4 text-right text-stone-700">
                            {formatDuration(item.motor2Duration)}
                          </td>

                          <td className="px-4 py-4 text-center">
                            <span
                              className={`inline-flex rounded-full px-3 py-1 text-xs font-medium ${
                                item.status === "completed"
                                  ? "bg-green-50 text-green-700"
                                  : "bg-red-50 text-red-700"
                              }`}
                            >
                              {item.status === "completed"
                                ? "Selesai"
                                : item.status === "interrupted"
                                  ? "Terhenti"
                                  : item.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="border-t border-stone-100 px-4 py-3 text-xs text-stone-500">
                  Menampilkan {history.length} catatan riwayat.
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === "device" && (
          <div className="w-full min-w-0 space-y-6">
            {sectionHeading(
              "Konfigurasi Perangkat",
              "Pantau konektivitas perangkat Automatic Feeder.",
            )}

            <section className="rounded-2xl border border-stone-200 bg-white p-5">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-orange-50 text-orange-600">
                  <Cpu size={22} />
                </div>

                <div>
                  <h3 className="font-semibold text-stone-800">
                    Status Perangkat
                  </h3>
                  <p className="text-sm text-stone-500">
                    Automatic Feeder ESP32
                  </p>
                </div>
              </div>

              <div className="mt-5">
                {statusRow(
                  "Status perangkat",
                  device
                    ? statusBadge(device.status === "online")
                    : "Menunggu data perangkat",
                )}
              </div>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-xl bg-stone-50 p-4">
                  <div className="flex items-center gap-2 text-sm text-stone-500">
                    <Clock size={16} />
                    Terakhir aktif
                  </div>
                  <p className="mt-2 font-medium text-stone-700">
                    {lastSeenAt
                      ? lastSeenAt.toLocaleString("id-ID")
                      : "Belum ada data"}
                  </p>
                </div>

                <div className="rounded-xl bg-stone-50 p-4">
                  <div className="flex items-center gap-2 text-sm text-stone-500">
                    <Cpu size={16} />
                    Firmware
                  </div>
                  <p className="mt-2 font-medium text-stone-700">
                    {device?.firmware ?? "Belum tersedia"}
                  </p>
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-stone-200 bg-white p-5">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                  <Wifi size={22} />
                </div>

                <div>
                  <h3 className="font-semibold text-stone-800">
                    Koneksi Jaringan
                  </h3>
                  <p className="text-sm text-stone-500">
                    Informasi jaringan Wi-Fi perangkat
                  </p>
                </div>
              </div>

              <div className="mt-5">
                {statusRow(
                  "Status jaringan",
                  device?.wifiConnected === undefined
                    ? "Menunggu data"
                    : statusBadge(device.wifiConnected),
                )}

                {statusRow("SSID", device?.ssid ?? "Belum tersedia")}

                {statusRow(
                  "Kekuatan sinyal",
                  <span className="inline-flex items-center gap-2">
                    <Signal size={16} />
                    {device?.rssi !== undefined
                      ? `${device.rssi} dBm`
                      : "Belum tersedia"}
                  </span>,
                )}
              </div>
            </section>

            <section className="rounded-2xl border border-stone-200 bg-white p-5">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-purple-50 text-purple-600">
                  <Radio size={22} />
                </div>

                <div>
                  <h3 className="font-semibold text-stone-800">
                    Koneksi MQTT Broker
                  </h3>
                  <p className="text-sm text-stone-500">
                    Komunikasi antara aplikasi dan perangkat
                  </p>
                </div>
              </div>

              <div className="mt-5">
                {statusRow("Status broker", statusBadge(connected))}
                {statusRow(
                  "Alamat broker",
                  process.env.NEXT_PUBLIC_EMQX_HOST ?? "Belum dikonfigurasi",
                )}
                {statusRow("Port", "8883")}
              </div>

              <div className="mt-5 border-t border-stone-100 pt-5">
                <button
                  type="button"
                  onClick={() =>
                    alert(
                      "Tes koneksi belum tersedia. MQTT Broker belum diintegrasikan.",
                    )
                  }
                  className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-orange-700 active:scale-[0.98]"
                >
                  <RefreshCw size={16} />
                  Tes Koneksi
                </button>
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
