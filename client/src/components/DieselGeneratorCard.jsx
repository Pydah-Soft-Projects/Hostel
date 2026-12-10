import React, { useState, useEffect, useMemo } from 'react';
import { ClockIcon, CheckIcon } from '@heroicons/react/24/outline';

const HOUR_OPTIONS = [
  0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 7, 8, 9, 10, 12, 14, 16, 18, 20, 24
];

const buildMonthDates = (monthStr) => {
  if (!monthStr || !/^\d{4}-\d{2}$/.test(monthStr)) return [];
  const [y, m] = monthStr.split('-').map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  const list = [];
  for (let d = 1; d <= lastDay; d++) {
    const dateStr = `${monthStr}-${String(d).padStart(2, '0')}`;
    const dt = new Date(`${dateStr}T00:00:00`);
    const label = dt.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      weekday: 'short'
    });
    list.push({ date: dateStr, label });
  }
  return list;
};

const DieselGeneratorCard = ({
  month,
  hostelId,
  requireHostel = false,
  dieselConfig = { enabled: false, ratePerLitre: 0 },
  generatorBill = { entries: [], totalHours: 0, dieselLitres: 0, perLitreAmount: 0, savedAmount: 0 },
  loading = false,
  submitting = false,
  onSaveBulkEntries,
  onSaveOverallLitres
}) => {
  const monthDates = useMemo(() => buildMonthDates(month), [month]);
  const [dayRows, setDayRows] = useState([]);
  const [overallLitres, setOverallLitres] = useState('');

  useEffect(() => {
    const entryByDate = new Map(
      (Array.isArray(generatorBill?.entries) ? generatorBill.entries : []).map((e) => [e.date, e])
    );
    setDayRows(
      monthDates.map(({ date, label }) => {
        const existing = entryByDate.get(date);
        const isOn = existing?.status === 'ON';
        return {
          date,
          label,
          checked: isOn,
          hours: isOn && existing?.hours ? String(existing.hours) : '',
          notes: existing?.notes || ''
        };
      })
    );
  }, [monthDates, generatorBill?.entries]);

  useEffect(() => {
    setOverallLitres(
      generatorBill?.dieselLitres != null && Number(generatorBill.dieselLitres) > 0
        ? String(generatorBill.dieselLitres)
        : ''
    );
  }, [generatorBill?.dieselLitres, month, hostelId]);

  if (!dieselConfig?.enabled) {
    return null;
  }

  const ratePerLitre = Number(dieselConfig.ratePerLitre) || 0;
  const canInteract = Boolean(month) && (!requireHostel || Boolean(hostelId)) && !loading && !submitting;

  const toggleDate = (dateStr) => {
    setDayRows((prev) =>
      prev.map((row) => {
        if (row.date !== dateStr) return row;
        const nextChecked = !row.checked;
        return {
          ...row,
          checked: nextChecked,
          hours: nextChecked ? (row.hours || '1') : '',
          notes: nextChecked ? row.notes : ''
        };
      })
    );
  };

  const updateRowField = (dateStr, field, value) => {
    setDayRows((prev) =>
      prev.map((row) => (row.date === dateStr ? { ...row, [field]: value } : row))
    );
  };

  const activeDaysCount = dayRows.filter((r) => r.checked).length;
  const liveTotalHours =
    Math.round(
      dayRows.reduce((sum, r) => sum + (r.checked ? Number(r.hours) || 0 : 0), 0) * 100
    ) / 100;

  const hasInvalidCheckedRow = dayRows.some(
    (r) => r.checked && (!r.hours || Number.isNaN(Number(r.hours)) || Number(r.hours) <= 0)
  );

  const handleSaveLogs = async () => {
    if (!canInteract || hasInvalidCheckedRow || !onSaveBulkEntries) return;
    const payload = dayRows
      .filter((r) => r.checked)
      .map((r) => ({
        date: r.date,
        status: 'ON',
        hours: Number(r.hours),
        notes: r.notes.trim()
      }));
    await onSaveBulkEntries(payload);
  };

  const parsedOverallLitres = Number(overallLitres);
  const previewAmount =
    !Number.isNaN(parsedOverallLitres) && parsedOverallLitres >= 0 && ratePerLitre > 0
      ? Math.round(parsedOverallLitres * ratePerLitre * 100) / 100
      : 0;

  const handleSaveLitres = async () => {
    if (!canInteract || ratePerLitre <= 0 || hasInvalidCheckedRow) return;
    if (overallLitres === '' || Number.isNaN(parsedOverallLitres) || parsedOverallLitres < 0) return;
    const currentEntries = dayRows
      .filter((r) => r.checked)
      .map((r) => ({
        date: r.date,
        status: 'ON',
        hours: Number(r.hours),
        notes: r.notes.trim()
      }));
    await onSaveOverallLitres(parsedOverallLitres, ratePerLitre, currentEntries);
  };

  return (
    <div className="mt-3 mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 sm:p-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-3">
        <div>
          <p className="text-xs sm:text-sm font-semibold uppercase tracking-wide text-amber-900 flex items-center gap-1.5">
            <ClockIcon className="w-4 h-4 text-amber-700" />
            Diesel / Generator Bill (Hostel)
          </p>
          <p className="text-[11px] sm:text-xs text-amber-800 mt-0.5">
            Check the dates when the generator was ON, select running hours, add notes, and save. Then enter overall diesel litres consumed.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-white border border-amber-300 text-amber-900">
            Rate: ₹{ratePerLitre}/L
          </span>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-amber-100 border border-amber-300 text-amber-900">
            ON Days: {activeDaysCount} / {dayRows.length}
          </span>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-green-100 border border-green-300 text-green-900">
            Overall Hours: {liveTotalHours} hrs
          </span>
        </div>
      </div>

      {/* All Dates Checklist Table */}
      {!month ? (
        <div className="rounded-md border border-amber-200 bg-white p-4 text-center text-xs text-gray-500">
          Select a billing month to view all dates.
        </div>
      ) : (
        <div className="rounded-md border border-amber-200 bg-white overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-amber-100/60 border-b border-amber-200">
            <span className="text-xs font-semibold text-amber-900">
              Daily Generator Log — {month}
            </span>
            <button
              type="button"
              onClick={handleSaveLogs}
              disabled={!canInteract || hasInvalidCheckedRow}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                canInteract && !hasInvalidCheckedRow
                  ? 'bg-amber-600 text-white hover:bg-amber-700'
                  : 'bg-gray-300 text-gray-500 cursor-not-allowed'
              }`}
            >
              <CheckIcon className="w-3.5 h-3.5" />
              {submitting ? 'Saving...' : 'Save Daily Logs'}
            </button>
          </div>

          <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
            <table className="min-w-full divide-y divide-gray-200 text-xs">
              <thead className="bg-gray-50 sticky top-0 z-10">
                <tr>
                  <th className="px-3 py-2 text-center font-semibold text-gray-600 w-16">ON</th>
                  <th className="px-3 py-2 text-left font-semibold text-gray-600 w-44">Date</th>
                  <th className="px-3 py-2 text-left font-semibold text-gray-600 w-40">Hours</th>
                  <th className="px-3 py-2 text-left font-semibold text-gray-600">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {dayRows.map((row) => {
                  const hasCustomHour =
                    row.hours && !HOUR_OPTIONS.map(String).includes(String(Number(row.hours)));
                  return (
                    <tr
                      key={row.date}
                      className={row.checked ? 'bg-green-50/40 hover:bg-green-50/70' : 'hover:bg-gray-50'}
                    >
                      <td className="px-3 py-2 text-center">
                        <input
                          type="checkbox"
                          checked={row.checked}
                          onChange={() => toggleDate(row.date)}
                          disabled={!canInteract}
                          className="h-4 w-4 rounded border-gray-300 text-amber-600 focus:ring-amber-500 cursor-pointer disabled:cursor-not-allowed"
                        />
                      </td>
                      <td
                        onClick={() => canInteract && toggleDate(row.date)}
                        className="px-3 py-2 whitespace-nowrap font-medium text-gray-800 cursor-pointer select-none"
                      >
                        {row.label}
                      </td>
                      <td className="px-3 py-2">
                        {row.checked ? (
                          <select
                            value={row.hours}
                            onChange={(e) => updateRowField(row.date, 'hours', e.target.value)}
                            disabled={!canInteract}
                            className="w-full rounded-md border border-amber-300 bg-white px-2 py-1 text-xs focus:border-amber-500 focus:ring-1 focus:ring-amber-500"
                          >
                            <option value="">Select hours</option>
                            {hasCustomHour && (
                              <option value={row.hours}>{row.hours} hrs</option>
                            )}
                            {HOUR_OPTIONS.map((h) => (
                              <option key={h} value={String(h)}>
                                {h} {h === 1 ? 'hr' : 'hrs'}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-gray-400">OFF</span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        {row.checked ? (
                          <input
                            type="text"
                            value={row.notes}
                            onChange={(e) => updateRowField(row.date, 'notes', e.target.value)}
                            disabled={!canInteract}
                            placeholder="Add notes (optional)"
                            className="w-full rounded-md border border-gray-300 bg-white px-2.5 py-1 text-xs focus:border-amber-500 focus:ring-1 focus:ring-amber-500"
                          />
                        ) : (
                          <span className="text-gray-300">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Overall Monthly Litres Consumed */}
      <div className="mt-3 rounded-md border border-amber-300 bg-white p-3">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
          <div className="text-xs text-gray-700">
            <p className="font-semibold text-amber-900">Overall Diesel Consumed ({month || 'Select Month'})</p>
            <p className="text-[11px] text-gray-500 mt-0.5">
              Overall Hours: <strong>{liveTotalHours} hrs</strong> (saved: {Number(generatorBill?.totalHours || 0)} hrs) · Rate:{' '}
              <strong>₹{ratePerLitre}/L</strong>
              {ratePerLitre <= 0 && (
                <span className="ml-1 text-red-600 font-medium">(Set Diesel Rate ₹/L in Settings)</span>
              )}
            </p>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-end gap-2">
            <div>
              <label className="block text-[11px] font-medium text-gray-700 mb-1">
                Overall Litres Consumed
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={overallLitres}
                onChange={(e) => setOverallLitres(e.target.value)}
                disabled={!canInteract || ratePerLitre <= 0}
                placeholder="e.g., 120"
                className="w-36 rounded-md border border-amber-300 bg-white px-2.5 py-1.5 text-xs focus:border-amber-500 focus:ring-1 focus:ring-amber-500 disabled:bg-gray-100"
              />
            </div>

            <div className="px-2.5 py-1.5 rounded-md bg-amber-50 border border-amber-200 text-xs text-amber-900 whitespace-nowrap">
              Total: <strong className="text-green-800">₹{previewAmount.toFixed(2)}</strong>
            </div>

            <button
              type="button"
              onClick={handleSaveLitres}
              disabled={
                !canInteract ||
                ratePerLitre <= 0 ||
                overallLitres === '' ||
                Number.isNaN(parsedOverallLitres) ||
                parsedOverallLitres < 0
              }
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                canInteract &&
                ratePerLitre > 0 &&
                overallLitres !== '' &&
                !Number.isNaN(parsedOverallLitres) &&
                parsedOverallLitres >= 0
                  ? 'bg-green-600 text-white hover:bg-green-700'
                  : 'bg-gray-300 text-gray-500 cursor-not-allowed'
              }`}
            >
              {submitting ? 'Saving...' : 'Save Diesel Total'}
            </button>
          </div>
        </div>
      </div>

      <p className="mt-2 text-[11px] sm:text-xs text-amber-900 font-medium">
        {loading
          ? 'Loading generator bill...'
          : requireHostel && !hostelId
            ? 'Select a hostel to manage diesel entries.'
            : month
              ? `Saved total for ${month}: ${Number(generatorBill.totalHours || 0)} hrs · ${Number(generatorBill.dieselLitres || 0)} L · ₹${Number(generatorBill.savedAmount || 0).toFixed(2)} (split across hostel eligible students)`
              : 'Select a billing month to manage diesel entries.'}
      </p>
    </div>
  );
};

export default DieselGeneratorCard;
