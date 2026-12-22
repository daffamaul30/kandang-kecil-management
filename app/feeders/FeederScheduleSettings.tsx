"use client";

import { useCallback, useEffect, useState } from "react";
import { Clock, RefreshCw } from "lucide-react";

type Schedule = {
  _id: string;
  feederName: string;
  time: string;
  enabled: boolean | string;
  motor1Duration: number;
  motor2Duration: number;
};

export default function FeederScheduleSettings() {
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadSchedules = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/data/feederSchedules", {
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error("Gagal mengambil pengaturan durasi motor.");
      }

      const data = await response.json();
      setSchedules(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat mengambil data.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSchedules();

    const handleDataSaved = () => {
      void loadSchedules();
    };

    window.addEventListener("data-saved", handleDataSaved);

    return () => {
      window.removeEventListener("data-saved", handleDataSaved);
    };
  }, [loadSchedules]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-stone-800">
            Durasi Pemberian Pakan
          </h2>
          <p className="mt-1 text-sm text-stone-500">
            Durasi motor mengikuti pengaturan masing-masing jadwal pakan.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadSchedules()}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl border border-stone-200 px-3 py-2 text-sm text-stone-600 hover:bg-stone-50 disabled:opacity-50"
        >
          <RefreshCw
            size={15}
            className={loading ? "animate-spin" : ""}
          />
          Muat ulang
        </button>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-stone-200 bg-white p-6 text-sm text-stone-500">
          Memuat pengaturan...
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
          {error}
        </div>
      ) : schedules.length === 0 ? (
        <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center">
          <Clock className="mx-auto text-stone-400" size={30} />
          <h3 className="mt-3 font-semibold text-stone-800">
            Belum ada pengaturan
          </h3>
          <p className="mt-1 text-sm text-stone-500">
            Tambahkan jadwal pakan terlebih dahulu untuk mengatur durasi
            masing-masing motor.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {schedules.map((schedule) => {
            const enabled =
              schedule.enabled !== false && schedule.enabled !== "false";

            return (
              <div
                key={schedule._id}
                className="rounded-2xl border border-stone-200 bg-white p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold text-stone-800">
                      {schedule.feederName}
                    </h3>
                    <p className="mt-1 text-sm text-stone-500">
                      Jadwal pukul {schedule.time}
                    </p>
                  </div>

                  <span
                    className={`rounded-full px-3 py-1 text-xs font-medium ${
                      enabled
                        ? "bg-green-50 text-green-700"
                        : "bg-stone-100 text-stone-500"
                    }`}
                  >
                    {enabled ? "Aktif" : "Nonaktif"}
                  </span>
                </div>

                <div className="mt-5 grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-orange-50 p-4">
                    <p className="text-xs font-medium text-orange-700">
                      Motor 1
                    </p>
                    <p className="mt-2 text-2xl font-bold text-orange-800">
                      {schedule.motor1Duration ?? 30}
                      <span className="ml-1 text-sm font-medium">detik</span>
                    </p>
                  </div>

                  <div className="rounded-xl bg-blue-50 p-4">
                    <p className="text-xs font-medium text-blue-700">
                      Motor 2
                    </p>
                    <p className="mt-2 text-2xl font-bold text-blue-800">
                      {schedule.motor2Duration ?? 45}
                      <span className="ml-1 text-sm font-medium">detik</span>
                    </p>
                  </div>
                </div>

                <p className="mt-4 text-xs leading-relaxed text-stone-500">
                  Kedua motor mulai bekerja bersamaan. Setiap motor berhenti
                  sendiri setelah durasi yang ditentukan tercapai.
                </p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}