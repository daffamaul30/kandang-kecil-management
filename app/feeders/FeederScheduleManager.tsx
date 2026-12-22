"use client";

import { useCallback, useEffect, useState } from "react";
import { Clock3, Pencil, Plus, RefreshCw, Trash2, X } from "lucide-react";

type Schedule = {
  _id: string;
  feederName: string;
  time: string;
  enabled: boolean | string;
  motor1Duration: number;
  motor2Duration: number;
};

const initialForm = {
  feederName: "",
  time: "08:00",
  enabled: true,
  motor1Duration: "30",
  motor2Duration: "45",
};

export default function FeederScheduleManager() {
  const [rows, setRows] = useState<Schedule[]>([]);
  const [form, setForm] = useState(initialForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/data/feederSchedules", {
        cache: "no-store",
      });
      if (!response.ok) throw new Error("Gagal mengambil jadwal.");

      const data = await response.json();
      setRows(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(true);
      setMessage(err instanceof Error ? err.message : "Gagal memuat data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function resetForm() {
    setEditingId(null);
    setForm(initialForm);
    setMessage("");
    setError(false);
  }

  function editSchedule(row: Schedule) {
    setEditingId(row._id);
    setForm({
      feederName: row.feederName || "",
      time: row.time || "08:00",
      enabled: row.enabled !== false && row.enabled !== "false",
      motor1Duration: String(row.motor1Duration ?? 30),
      motor2Duration: String(row.motor2Duration ?? 45),
    });
    setMessage("");
    setError(false);
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const motor1 = Number(form.motor1Duration);
    const motor2 = Number(form.motor2Duration);

    if (!form.feederName.trim()) {
      setError(true);
      setMessage("Nama jadwal wajib diisi.");
      return;
    }

    if (
      !Number.isInteger(motor1) ||
      motor1 < 1 ||
      motor1 > 3600 ||
      !Number.isInteger(motor2) ||
      motor2 < 1 ||
      motor2 > 3600
    ) {
      setError(true);
      setMessage("Durasi motor harus berupa angka 1–3600 detik.");
      return;
    }

    setSaving(true);
    setMessage("");
    setError(false);

    try {
      const response = await fetch("/api/data/feederSchedules", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(editingId ? { _id: editingId } : {}),
          feederName: form.feederName.trim(),
          time: form.time,
          enabled: form.enabled,
          motor1Duration: motor1,
          motor2Duration: motor2,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Gagal menyimpan jadwal.");
      }

      setMessage(
        editingId
          ? "Jadwal berhasil diperbarui."
          : "Jadwal berhasil ditambahkan.",
      );

      setForm(initialForm);
      setEditingId(null);
      await load();
      window.dispatchEvent(new Event("data-saved"));
    } catch (err) {
      setError(true);
      setMessage(
        err instanceof Error ? err.message : "Terjadi kesalahan.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function deleteSchedule(row: Schedule) {
    if (!window.confirm(`Hapus jadwal ${row.feederName}?`)) return;

    try {
      const response = await fetch("/api/data/feederSchedules", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ _id: row._id }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Gagal menghapus jadwal.");
      }

      if (editingId === row._id) resetForm();

      setMessage("Jadwal berhasil dihapus.");
      setError(false);

      await load();
      window.dispatchEvent(new Event("data-saved"));
    } catch (err) {
      setError(true);
      setMessage(
        err instanceof Error ? err.message : "Gagal menghapus jadwal.",
      );
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-stone-800">
          Jadwal Pakan
        </h2>
        <p className="mt-1 text-sm text-stone-500">
          Atur waktu pemberian pakan dan durasi motor untuk setiap jadwal.
        </p>
      </div>

      <form
        onSubmit={save}
        className="w-full max-w-3xl space-y-4 rounded-2xl border border-brand-100 bg-white p-5 shadow-soft"
      >
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-brand-900">
            {editingId ? "Edit Jadwal" : "Tambah Jadwal"}
          </h3>

          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="flex items-center gap-1 text-sm text-stone-500"
            >
              <X size={16} /> Batal
            </button>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium text-stone-700">
            Nama jadwal
            <input
              required
              maxLength={60}
              value={form.feederName}
              onChange={(e) =>
                setForm({ ...form, feederName: e.target.value })
              }
              placeholder="Contoh: Makan Pagi"
              className="mt-1 w-full rounded-xl border border-stone-200 p-3"
            />
          </label>

          <label className="text-sm font-medium text-stone-700">
            Waktu pemberian
            <input
              type="time"
              required
              value={form.time}
              onChange={(e) =>
                setForm({ ...form, time: e.target.value })
              }
              className="mt-1 w-full rounded-xl border border-stone-200 p-3"
            />
          </label>
        </div>

        <div className="rounded-xl bg-stone-50">
          <h4 className="mb-3 flex items-center gap-2 font-semibold text-stone-800">
            <Clock3 size={18} className="text-orange-600" />
            Durasi motor
          </h4>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium text-stone-700">
              Motor 1 (detik)
              <input
                type="number"
                min="1"
                max="3600"
                required
                value={form.motor1Duration}
                onChange={(e) =>
                  setForm({ ...form, motor1Duration: e.target.value })
                }
                className="mt-1 w-full rounded-xl border border-stone-200 bg-white p-3"
              />
            </label>

            <label className="text-sm font-medium text-stone-700">
              Motor 2 (detik)
              <input
                type="number"
                min="1"
                max="3600"
                required
                value={form.motor2Duration}
                onChange={(e) =>
                  setForm({ ...form, motor2Duration: e.target.value })
                }
                className="mt-1 w-full rounded-xl border border-stone-200 bg-white p-3"
              />
            </label>
          </div>

          <p className="mt-2 text-xs text-stone-500">
            Kedua motor mulai bersamaan dan berhenti sesuai durasi masing-masing.
          </p>
        </div>

        <label className="flex items-center gap-2 text-sm text-stone-700">
          <input
            type="checkbox"
            checked={form.enabled}
            onChange={(e) =>
              setForm({ ...form, enabled: e.target.checked })
            }
            className="accent-orange-600"
          />
          Jadwal aktif
        </label>

        <button
          type="submit"
          disabled={saving}
          className="flex items-center gap-2 rounded-xl bg-brand-600 px-5 py-3 font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
        >
          {saving ? (
            <RefreshCw size={16} className="animate-spin" />
          ) : (
            <Plus size={16} />
          )}
          {saving
            ? "Menyimpan..."
            : editingId
              ? "Simpan Perubahan"
              : "Simpan Jadwal"}
        </button>

        {message && (
          <p className={`text-sm ${error ? "text-red-600" : "text-green-700"}`}>
            {message}
          </p>
        )}
      </form>

      <section className="rounded-2xl border border-brand-100 bg-white p-5 shadow-soft">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-brand-900">Data tersimpan</h3>
          <button
            type="button"
            onClick={() => void load()}
            className="flex items-center gap-2 text-sm text-stone-500"
          >
            <RefreshCw size={15} /> Muat ulang
          </button>
        </div>

        {loading ? (
          <p className="mt-4 text-sm text-stone-500">Memuat jadwal...</p>
        ) : rows.length === 0 ? (
          <p className="mt-4 text-sm text-stone-500">
            Belum ada jadwal pakan.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead>
                <tr className="border-b text-stone-500">
                  <th className="p-3">Nama</th>
                  <th className="p-3">Waktu</th>
                  <th className="p-3">Motor 1</th>
                  <th className="p-3">Motor 2</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row._id} className="border-b last:border-0">
                    <td className="p-3 font-medium">{row.feederName}</td>
                    <td className="p-3">{row.time}</td>
                    <td className="p-3">
                      {row.motor1Duration ?? 30} detik
                    </td>
                    <td className="p-3">
                      {row.motor2Duration ?? 45} detik
                    </td>
                    <td className="p-3">
                      <span
                        className={`rounded-full px-2 py-1 text-xs ${
                          row.enabled === false || row.enabled === "false"
                            ? "bg-stone-100 text-stone-600"
                            : "bg-green-50 text-green-700"
                        }`}
                      >
                        {row.enabled === false || row.enabled === "false"
                          ? "Nonaktif"
                          : "Aktif"}
                      </span>
                    </td>
                    <td className="whitespace-nowrap p-3 text-right">
                      <button
                        type="button"
                        onClick={() => editSchedule(row)}
                        className="mr-3 inline-flex items-center gap-1 text-brand-700"
                      >
                        <Pencil size={14} /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteSchedule(row)}
                        className="inline-flex items-center gap-1 text-red-600"
                      >
                        <Trash2 size={14} /> Hapus
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}