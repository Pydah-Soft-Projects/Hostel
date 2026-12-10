import React, { useState, useEffect } from 'react';
import api from '../../utils/axios';
import toast from 'react-hot-toast';
import { Cog6ToothIcon } from '@heroicons/react/24/outline';
import SEO from '../../components/SEO';

const RoomElectricitySettings = () => {
  const [defaultRate, setDefaultRate] = useState('');
  const [loadingDefaultRate, setLoadingDefaultRate] = useState(false);
  const [savingDefaultRate, setSavingDefaultRate] = useState(false);

  const [dieselConfig, setDieselConfig] = useState({
    enabled: false,
    ratePerLitre: ''
  });
  const [savingDieselSettings, setSavingDieselSettings] = useState(false);

  const [feeHeads, setFeeHeads] = useState([]);
  const [loadingFeeHeads, setLoadingFeeHeads] = useState(false);
  const [selectedFeeHeadId, setSelectedFeeHeadId] = useState('');
  const [savedFeeHead, setSavedFeeHead] = useState({ id: null, code: null, name: null });
  const [savingSettings, setSavingSettings] = useState(false);

  const fetchDefaultRate = async () => {
    setLoadingDefaultRate(true);
    try {
      const response = await api.get('/api/admin/rooms/electricity-settings');
      if (response.data.success) {
        const data = response.data.data || {};
        const rate = data.defaultRate ?? response.data.rate ?? '';
        setDefaultRate(rate.toString());
        setSavedFeeHead({
          id: data.feeHeadId || null,
          code: data.feeHeadCode || null,
          name: data.feeHeadName || null
        });
        setSelectedFeeHeadId(data.feeHeadId || '');
        setDieselConfig({
          enabled: Boolean(data.dieselBillingEnabled),
          ratePerLitre: data.dieselRatePerLitre != null ? String(data.dieselRatePerLitre) : ''
        });
      }
    } catch (error) {
      console.error('Error fetching electricity settings:', error);
      toast.error('Failed to fetch electricity settings');
    } finally {
      setLoadingDefaultRate(false);
    }
  };

  const fetchFeeHeads = async () => {
    setLoadingFeeHeads(true);
    try {
      const response = await api.get('/api/admin/rooms/fee-heads');
      if (response.data.success) {
        setFeeHeads(response.data.feeHeads || []);
      } else {
        toast.error(response.data.message || 'Failed to load fee heads');
      }
    } catch (error) {
      console.error('Error fetching fee heads:', error);
      toast.error(error.response?.data?.message || 'Failed to load fee heads from Fees DB');
    } finally {
      setLoadingFeeHeads(false);
    }
  };

  useEffect(() => {
    fetchDefaultRate();
    fetchFeeHeads();
  }, []);

  const handleSaveDefaultRate = async () => {
    if (!defaultRate || isNaN(Number(defaultRate)) || Number(defaultRate) <= 0) {
      toast.error('Please enter a valid positive number for the rate');
      return;
    }

    setSavingDefaultRate(true);
    try {
      const response = await api.post('/api/admin/rooms/electricity-settings', {
        defaultRate: Number(defaultRate)
      });
      if (response.data.success) {
        toast.success('Default electricity rate saved successfully!');
      } else {
        throw new Error(response.data.message || 'Failed to save default rate');
      }
    } catch (error) {
      console.error('Error saving default rate:', error);
      toast.error(error.response?.data?.message || 'Failed to save default rate');
    } finally {
      setSavingDefaultRate(false);
    }
  };

  const handleSaveDieselSettings = async () => {
    const rate = Number(dieselConfig.ratePerLitre || 0);
    if (Number.isNaN(rate) || rate < 0) {
      toast.error('Diesel rate per litre must be 0 or more.');
      return;
    }
    if (dieselConfig.enabled && rate <= 0) {
      toast.error('Please enter a positive Rate per Litre when enabling diesel billing.');
      return;
    }
    setSavingDieselSettings(true);
    try {
      const response = await api.post('/api/admin/rooms/electricity-settings', {
        dieselBillingEnabled: Boolean(dieselConfig.enabled),
        dieselRatePerLitre: rate
      });
      if (response.data.success) {
        const data = response.data.data || {};
        setDieselConfig({
          enabled: Boolean(data.dieselBillingEnabled),
          ratePerLitre: String(data.dieselRatePerLitre ?? rate)
        });
        toast.success('Diesel billing settings saved');
      } else {
        throw new Error(response.data.message || 'Failed to save diesel settings');
      }
    } catch (error) {
      console.error('Error saving diesel settings:', error);
      toast.error(error.response?.data?.message || 'Failed to save diesel settings');
    } finally {
      setSavingDieselSettings(false);
    }
  };

  const handleSaveFeeHead = async () => {
    if (!selectedFeeHeadId) {
      toast.error('Please select a fee head');
      return;
    }
    const head = feeHeads.find((h) => h._id === selectedFeeHeadId);
    setSavingSettings(true);
    try {
      const response = await api.post('/api/admin/rooms/electricity-settings', {
        feeHeadId: selectedFeeHeadId,
        feeHeadCode: head?.code || null,
        feeHeadName: head?.name || null
      });
      if (response.data.success) {
        const d = response.data.data || {};
        setSavedFeeHead({
          id: d.feeHeadId || selectedFeeHeadId,
          code: d.feeHeadCode || head?.code || null,
          name: d.feeHeadName || head?.name || null
        });
        toast.success('Electricity fee head saved!');
      } else {
        throw new Error(response.data.message || 'Failed to save fee head');
      }
    } catch (error) {
      console.error('Error saving fee head:', error);
      toast.error(error.response?.data?.message || 'Failed to save fee head');
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <div className="mx-auto mt-12 sm:mt-0 space-y-4 sm:space-y-6">
      <SEO title="Electricity & Generator Settings" />

      <div>
        <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold bg-gradient-to-r from-blue-900 to-blue-700 bg-clip-text text-transparent flex items-center gap-2">
          <Cog6ToothIcon className="w-6 h-6 sm:w-7 sm:h-7 text-blue-700" />
          Rooms Billing Settings
        </h1>
        <p className="text-xs sm:text-sm text-gray-500 mt-1">
          Configure electricity rates, diesel generator billing, fee heads, and review calculation formulas
        </p>
      </div>

      {/* Electricity Rate Settings */}
      <div className="bg-white rounded-lg shadow-sm p-4 sm:p-6">
        <h2 className="text-lg sm:text-xl font-bold text-gray-900 mb-4">Electricity Rate Settings</h2>
        <p className="text-sm text-gray-600 mb-6">
          Set the default electricity rate per unit. This rate will be used for all new bills unless a specific rate is provided.
        </p>

        <div className="max-w-md space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Default Rate per Unit (₹)
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={defaultRate}
              onChange={(e) => setDefaultRate(e.target.value)}
              placeholder="e.g., 5.00"
              disabled={loadingDefaultRate || savingDefaultRate}
              className="w-full px-4 py-3 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 disabled:bg-gray-100 disabled:cursor-not-allowed"
            />
          </div>

          <div className="flex gap-3">
            <button
              onClick={handleSaveDefaultRate}
              disabled={loadingDefaultRate || savingDefaultRate || !defaultRate}
              className={`px-6 py-3 text-sm font-medium rounded-lg transition-colors ${loadingDefaultRate || savingDefaultRate || !defaultRate
                ? 'bg-gray-400 text-gray-200 cursor-not-allowed'
                : 'bg-blue-600 text-white hover:bg-blue-700'
                }`}
            >
              {savingDefaultRate ? 'Saving...' : 'Save Default Rate'}
            </button>
            <button
              onClick={fetchDefaultRate}
              disabled={loadingDefaultRate || savingDefaultRate}
              className="px-6 py-3 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loadingDefaultRate ? 'Loading...' : 'Refresh'}
            </button>
          </div>
        </div>
      </div>

      {/* Diesel / Generator Billing Settings */}
      <div className="bg-white rounded-lg shadow-sm p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-gray-900">Diesel / Generator Billing</h2>
            <p className="text-sm text-gray-600 mt-1">
              Enable this setting to activate the Generator Bill setup. Wardens log daily generator ON/OFF status &amp; hours, and enter overall monthly litres consumed × the per-litre rate configured here.
            </p>
          </div>
          <label className="inline-flex items-center gap-2.5 cursor-pointer select-none shrink-0">
            <input
              type="checkbox"
              checked={dieselConfig.enabled}
              onChange={(e) => setDieselConfig((prev) => ({ ...prev, enabled: e.target.checked }))}
              className="sr-only peer"
            />
            <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-amber-400 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all relative peer-checked:bg-amber-600"></div>
            <span className="text-sm font-medium text-gray-800">
              {dieselConfig.enabled ? 'Enabled' : 'Disabled'}
            </span>
          </label>
        </div>

        <div className="max-w-sm">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Diesel Rate (₹ per Litre)
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={dieselConfig.ratePerLitre}
              onChange={(e) => setDieselConfig((prev) => ({ ...prev, ratePerLitre: e.target.value }))}
              placeholder="e.g., 95"
              className="w-full px-4 py-2.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-amber-500"
            />
          </div>
        </div>

        <div className="mt-4">
          <button
            type="button"
            onClick={handleSaveDieselSettings}
            disabled={savingDieselSettings}
            className={`px-6 py-2.5 text-sm font-medium rounded-lg transition-colors ${
              savingDieselSettings
                ? 'bg-gray-400 text-gray-200 cursor-not-allowed'
                : 'bg-amber-600 text-white hover:bg-amber-700'
            }`}
          >
            {savingDieselSettings ? 'Saving…' : 'Save Diesel Settings'}
          </button>
        </div>
      </div>

      {/* Fee Head for Demands */}
      <div className="bg-white rounded-lg shadow-sm p-4 sm:p-6">
        <h2 className="text-lg sm:text-xl font-bold text-gray-900 mb-4">Fee Head for Demands</h2>
        <p className="text-sm text-gray-600 mb-4">
          Select the fee head from Fee Management. When an electricity bill is saved for a room,
          each occupant (active hostel request for that month) gets a share based on attendance and a demand
          is created/updated under this fee head in Fees DB.
        </p>

        {savedFeeHead.id && (
          <div className="mb-4 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
            Currently mapped:{' '}
            <span className="font-semibold">
              {savedFeeHead.code ? `${savedFeeHead.code} — ` : ''}
              {savedFeeHead.name || savedFeeHead.id}
            </span>
          </div>
        )}

        <div className="max-w-lg space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Fee Head
            </label>
            <select
              value={selectedFeeHeadId}
              onChange={(e) => setSelectedFeeHeadId(e.target.value)}
              disabled={loadingFeeHeads || savingSettings}
              className="w-full px-4 py-3 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 disabled:bg-gray-100"
            >
              <option value="">
                {loadingFeeHeads ? 'Loading fee heads…' : 'Select a fee head'}
              </option>
              {feeHeads.map((head) => (
                <option key={head._id} value={head._id}>
                  {(head.code ? `${head.code} — ` : '') + (head.name || head._id)}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              onClick={handleSaveFeeHead}
              disabled={!selectedFeeHeadId || savingSettings || loadingFeeHeads}
              className={`px-6 py-3 text-sm font-medium rounded-lg transition-colors ${!selectedFeeHeadId || savingSettings || loadingFeeHeads
                ? 'bg-gray-400 text-gray-200 cursor-not-allowed'
                : 'bg-blue-600 text-white hover:bg-blue-700'
                }`}
            >
              {savingSettings ? 'Saving…' : 'Save Fee Head'}
            </button>
            <button
              onClick={fetchFeeHeads}
              disabled={loadingFeeHeads || savingSettings}
              className="px-6 py-3 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors disabled:opacity-50"
            >
              {loadingFeeHeads ? 'Loading…' : 'Refresh Fee Heads'}
            </button>
          </div>
        </div>
      </div>

      {/* How Electricity Bills Are Calculated */}
      <div className="bg-white rounded-lg shadow-sm p-4 sm:p-6">
        <h2 className="text-lg sm:text-xl font-bold text-gray-900 mb-2 flex items-center gap-2">
          <span>⚡</span> How Electricity Bills Are Calculated
        </h2>
        <p className="text-sm text-gray-500 mb-6">
          Month-by-month flow used when saving room bills and generator diesel. Use{' '}
          <strong>Preview Shares</strong> on a room total to see the electricity split before saving.
        </p>

        <div className="space-y-5">
          {/* Step 1 */}
          <div className="flex gap-4">
            <div className="flex-shrink-0 w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center text-sm font-bold">1</div>
            <div>
              <p className="text-sm font-semibold text-gray-800">Room meter → electricity total</p>
              <div className="text-sm text-gray-600 mt-1 space-y-1.5">
                <p>
                  <code className="bg-gray-100 px-1.5 py-0.5 rounded text-xs">Single Meter: Consumption = End Units − Start Units</code>
                </p>
                <p>
                  <code className="bg-gray-100 px-1.5 py-0.5 rounded text-xs">Dual Meter: Consumption = (Meter 1 End − Start) + (Meter 2 End − Start)</code>
                </p>
                <p>
                  <code className="bg-blue-50 text-blue-800 px-1.5 py-0.5 rounded text-xs font-medium">Room Electricity Total = Consumption × Rate (₹/unit)</code>
                </p>
              </div>
            </div>
          </div>

          {/* Step 2 */}
          <div className="flex gap-4">
            <div className="flex-shrink-0 w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center text-sm font-bold">2</div>
            <div>
              <p className="text-sm font-semibold text-gray-800">Find occupants &amp; count attendance days</p>
              <p className="text-sm text-gray-600 mt-1">
                Anyone whose hostel stay in that room <strong>overlaps the billing month</strong> (still active,
                transferred mid-month, or left mid-month) is included. For each student, we count their{' '}
                <strong>attendance days</strong> (any day with Morning, Evening, or Night attendance marked present)
                during their stay in that room.
              </p>
            </div>
          </div>

          {/* Step 3 */}
          <div className="flex gap-4">
            <div className="flex-shrink-0 w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center text-sm font-bold">3</div>
            <div>
              <p className="text-sm font-semibold text-gray-800">Stay window for attendance &amp; transfers</p>
              <p className="text-sm text-gray-600 mt-1">
                Attendance is counted within each student&apos;s stay dates in that room:
                <br />
                <strong>Existing student</strong> → full calendar month<br />
                <strong>Mid-month joiner</strong> → joining date → month end (inclusive)<br />
                <strong>Mid-month leaver / NOC</strong> → month start → left / vacating date (inclusive)<br />
                <strong>Mid-month room transfer</strong> → old room up to day before transfer; new room from transfer date → month end
              </p>
            </div>
          </div>

          {/* Step 4 */}
          <div className="flex gap-4">
            <div className="flex-shrink-0 w-8 h-8 rounded-full bg-indigo-600 text-white flex items-center justify-center text-sm font-bold">4</div>
            <div>
              <p className="text-sm font-semibold text-gray-800">Split the room electricity total by attendance</p>
              <p className="text-sm text-gray-600 mt-1">
                Whether or not there are mid-month joiners or NOCs, the room total is divided proportionally
                by each student&apos;s <strong>attendance days</strong> (rounded to nearest rupee).
              </p>
              <div className="mt-3 grid sm:grid-cols-2 gap-3">
                <div className="rounded-lg border border-blue-200 bg-blue-50 p-3">
                  <p className="text-xs font-semibold text-blue-800 mb-1">Attendance-based split (primary)</p>
                  <p className="text-xs text-blue-700 space-y-1">
                    <span className="block">Used whenever at least one occupant has attendance marked (&gt; 0 days).</span>
                    <code className="inline-block bg-blue-100 px-1.5 py-0.5 rounded">Total Attendance Days = Σ (Each Student&apos;s Attendance Days)</code><br />
                    <code className="inline-block bg-blue-100 px-1.5 py-0.5 rounded">Electricity Share = round(My Attendance Days × (Room Total ÷ Total Attendance Days))</code>
                  </p>
                </div>
                <div className="rounded-lg border border-gray-200 bg-gray-50 p-3">
                  <p className="text-xs font-semibold text-gray-700 mb-1">Fallback (if 0 attendance marked)</p>
                  <p className="text-xs text-gray-600 space-y-1">
                    <span className="block">Only when Total Attendance Days = 0 for the whole room/month.</span>
                    <code className="inline-block bg-gray-200 px-1.5 py-0.5 rounded">Full month: round(Room Total ÷ Occupant Count)</code><br />
                    <code className="inline-block bg-gray-200 px-1.5 py-0.5 rounded">Partial month: round(My Billing Days × (Room Total ÷ Total Billing Days))</code>
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Step 5 */}
          <div className="flex gap-4">
            <div className="flex-shrink-0 w-8 h-8 rounded-full bg-green-600 text-white flex items-center justify-center text-sm font-bold">5</div>
            <div>
              <p className="text-sm font-semibold text-gray-800">Generator (hostel diesel pool)</p>
              <div className="text-sm text-gray-600 mt-1 space-y-1.5">
                <p>
                  Split across <strong>all overlapping students in the hostel</strong> for that month (hostel-wide, not per room) using the same attendance-based rule.
                </p>
                <p>
                  <code className="bg-green-50 text-green-800 px-1.5 py-0.5 rounded text-xs">Generator Total = Overall Diesel Litres × ₹ per Litre</code>
                </p>
                <p>
                  <code className="bg-blue-50 text-blue-800 px-1.5 py-0.5 rounded text-xs">Generator Share = round(My Attendance Days × (Generator Total ÷ Hostel Total Attendance Days))</code>
                </p>
              </div>
            </div>
          </div>

          {/* Step 6 */}
          <div className="flex gap-4">
            <div className="flex-shrink-0 w-8 h-8 rounded-full bg-purple-600 text-white flex items-center justify-center text-sm font-bold">6</div>
            <div>
              <p className="text-sm font-semibold text-gray-800">Final amount → fee demand</p>
              <div className="text-sm text-gray-600 mt-1 space-y-1">
                <p>
                  <code className="bg-purple-50 text-purple-800 px-1.5 py-0.5 rounded text-xs font-medium">Final Share = max(0, (Electricity Share + Generator Share) − NOC Adjustment)</code>
                </p>
                <p className="text-xs text-gray-500">
                  NOC Adjustment deducts any already-calculated NOC electricity bill overlapping the month. Posted to Fees under the configured fee head above. Editing a bill later updates the demand.
                </p>
              </div>
            </div>
          </div>

          {/* Example */}
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
            <p className="text-xs font-bold text-amber-800 mb-3">Examples — attendance-based split (rounded to nearest ₹)</p>
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 text-xs text-amber-700 leading-relaxed">
              <div className="rounded-lg border border-amber-200 bg-white/70 p-3">
                <p className="font-semibold text-amber-800 mb-1">Example 1 — Full-month students (no joiners/NOC)</p>
                <p>
                  Room 306 · July 2026 · Room electricity total <strong>₹1,500</strong><br />
                  • Student A: present <strong>28 days</strong><br />
                  • Student B: present <strong>22 days</strong><br /><br />
                  Total attendance days = 28 + 22 = <strong>50</strong><br />
                  Per-attendance-day rate = ₹1,500 ÷ 50 = <strong>₹30.00</strong><br />
                  A = round(28 × 30) = <strong>₹840</strong> · B = round(22 × 30) = <strong>₹660</strong>
                </p>
              </div>

              <div className="rounded-lg border border-amber-200 bg-white/70 p-3">
                <p className="font-semibold text-amber-800 mb-1">Example 2 — Existing student + mid-month joiner</p>
                <p>
                  Room 306 · July 2026 · Room electricity total <strong>₹1,332</strong><br />
                  • Student A: existing student, present <strong>26 days</strong><br />
                  • Student B: joined 15 Jul, present <strong>14 days</strong><br /><br />
                  Total attendance days = 26 + 14 = <strong>40</strong><br />
                  Per-attendance-day rate = ₹1,332 ÷ 40 = <strong>₹33.30</strong><br />
                  A = round(26 × 33.30) = <strong>₹866</strong> · B = round(14 × 33.30) = <strong>₹466</strong>
                </p>
              </div>

              <div className="rounded-lg border border-amber-200 bg-white/70 p-3">
                <p className="font-semibold text-amber-800 mb-1">Example 3 — Existing student + NOC student</p>
                <p>
                  Room 306 · July 2026 · Room electricity total <strong>₹1,200</strong><br />
                  • Student A: stayed full month, present <strong>25 days</strong><br />
                  • Student B: left on 20 Jul (NOC), present <strong>15 days</strong><br /><br />
                  Total attendance days = 25 + 15 = <strong>40</strong><br />
                  Per-attendance-day rate = ₹1,200 ÷ 40 = <strong>₹30.00</strong><br />
                  A = round(25 × 30) = <strong>₹750</strong> · B = round(15 × 30) = <strong>₹450</strong>
                </p>
              </div>

              <div className="rounded-lg border border-amber-200 bg-white/70 p-3">
                <p className="font-semibold text-amber-800 mb-1">Example 4 — Fallback when 0 attendance is marked</p>
                <p>
                  If no attendance is recorded yet for any student in the room (<strong>Total Attendance Days = 0</strong>):<br />
                  • Full-month room (2 students, ₹1,000) → equal split: <strong>₹500</strong> each<br />
                  • Partial-month room (31 + 13 billing days, ₹1,000) → billing-days split: A = <strong>₹705</strong>, B = <strong>₹295</strong>
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default RoomElectricitySettings;
