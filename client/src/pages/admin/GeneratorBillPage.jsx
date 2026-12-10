import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../../utils/axios';
import toast from 'react-hot-toast';
import { Cog6ToothIcon, FireIcon } from '@heroicons/react/24/outline';
import DieselGeneratorCard from '../../components/DieselGeneratorCard';
import SEO from '../../components/SEO';

const getDefaultBillingMonth = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const prevMonth = month === 1 ? 12 : month - 1;
  const prevYear = month === 1 ? year - 1 : year;
  return `${prevYear}-${String(prevMonth).padStart(2, '0')}`;
};

const GeneratorBillPage = () => {
  const [hostels, setHostels] = useState([]);
  const [selectedHostel, setSelectedHostel] = useState('');
  const [month, setMonth] = useState(getDefaultBillingMonth);
  const [dieselConfig, setDieselConfig] = useState({
    enabled: false,
    ratePerLitre: 0
  });
  const [loadingSettings, setLoadingSettings] = useState(true);
  const [generatorBill, setGeneratorBill] = useState({
    month: '',
    totalHours: 0,
    dieselLitres: 0,
    perLitreAmount: 0,
    savedAmount: 0,
    entries: [],
    updatedAt: null
  });
  const [loadingBill, setLoadingBill] = useState(false);
  const [savingBill, setSavingBill] = useState(false);

  const fetchSettingsAndHostels = async () => {
    setLoadingSettings(true);
    try {
      const [settingsRes, hostelsRes] = await Promise.all([
        api.get('/api/admin/rooms/electricity-settings'),
        api.get('/api/hostels')
      ]);
      if (settingsRes.data?.success) {
        const data = settingsRes.data.data || {};
        setDieselConfig({
          enabled: Boolean(data.dieselBillingEnabled),
          ratePerLitre: Number(data.dieselRatePerLitre) || 0
        });
      }
      if (hostelsRes.data?.success) {
        const list = hostelsRes.data.data || [];
        setHostels(list);
        if (list.length > 0 && !selectedHostel) {
          setSelectedHostel(list[0]._id);
        }
      }
    } catch (error) {
      console.error('Error loading generator settings/hostels:', error);
      toast.error('Failed to load generator settings');
    } finally {
      setLoadingSettings(false);
    }
  };

  const fetchGeneratorBill = async (targetMonth, hostelId) => {
    if (!targetMonth || !hostelId) {
      setGeneratorBill({
        month: '',
        totalHours: 0,
        dieselLitres: 0,
        perLitreAmount: 0,
        savedAmount: 0,
        entries: [],
        updatedAt: null
      });
      return;
    }
    setLoadingBill(true);
    try {
      const res = await api.get('/api/admin/rooms/generator-bill', {
        params: { month: targetMonth, hostel: hostelId }
      });
      if (res.data?.success) {
        const data = res.data.data || {};
        setGeneratorBill({
          month: targetMonth,
          totalHours: Number(data.totalHours) || 0,
          dieselLitres: Number(data.dieselLitres) || 0,
          perLitreAmount: Number(data.perLitreAmount) || 0,
          savedAmount: Number(data.amount) || 0,
          entries: Array.isArray(data.entries) ? data.entries : [],
          updatedAt: data.updatedAt || null
        });
      }
    } catch (error) {
      console.error('Error fetching generator bill:', error);
      toast.error(error.response?.data?.message || 'Failed to fetch generator bill');
    } finally {
      setLoadingBill(false);
    }
  };

  useEffect(() => {
    fetchSettingsAndHostels();
  }, []);

  useEffect(() => {
    if (dieselConfig.enabled && month && selectedHostel) {
      fetchGeneratorBill(month, selectedHostel);
    }
  }, [dieselConfig.enabled, month, selectedHostel]);

  const handleSaveBulkEntries = async (entries) => {
    if (!month || !selectedHostel) {
      toast.error('Select a hostel and billing month first.');
      return false;
    }
    setSavingBill(true);
    try {
      const res = await api.post('/api/admin/rooms/generator-bill/entries/bulk', {
        month,
        hostel: selectedHostel,
        entries
      });
      if (res.data?.success) {
        const data = res.data.data || {};
        setGeneratorBill({
          month,
          totalHours: Number(data.totalHours) || 0,
          dieselLitres: Number(data.dieselLitres) || 0,
          perLitreAmount: Number(data.perLitreAmount) || 0,
          savedAmount: Number(data.amount) || 0,
          entries: Array.isArray(data.entries) ? data.entries : [],
          updatedAt: data.updatedAt || null
        });
        toast.success(res.data.message || 'Daily generator logs saved.');
        return true;
      }
      throw new Error(res.data?.message || 'Failed to save daily logs');
    } catch (error) {
      console.error('Error saving generator logs:', error);
      toast.error(error.response?.data?.message || 'Failed to save daily logs');
      return false;
    } finally {
      setSavingBill(false);
    }
  };

  const handleSaveOverallLitres = async (dieselLitres, perLitreAmount, entries = null) => {
    if (!month || !selectedHostel) return;
    setSavingBill(true);
    try {
      const res = await api.post('/api/admin/rooms/generator-bill', {
        month,
        hostel: selectedHostel,
        dieselLitres,
        perLitreAmount,
        ...(Array.isArray(entries) ? { entries } : {})
      });
      if (res.data?.success) {
        const data = res.data.data || {};
        setGeneratorBill({
          month,
          totalHours: Number(data.totalHours) || 0,
          dieselLitres: Number(data.dieselLitres) || 0,
          perLitreAmount: Number(data.perLitreAmount) || 0,
          savedAmount: Number(data.amount) || 0,
          entries: Array.isArray(data.entries) ? data.entries : [],
          updatedAt: data.updatedAt || null
        });
        const synced = data.syncQueued ? ' · room bills updating in background' : '';
        toast.success(`Generator bill saved (₹${Number(data.amount || 0).toFixed(2)})${synced}`);
      }
    } catch (error) {
      console.error('Error saving generator bill:', error);
      toast.error(error.response?.data?.message || 'Failed to save generator bill');
    } finally {
      setSavingBill(false);
    }
  };

  return (
    <div className="mx-auto mt-12 sm:mt-0">
      <SEO title="Generator Bill" />

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4 sm:mb-6">
        <div>
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold bg-gradient-to-r from-amber-800 to-amber-600 bg-clip-text text-transparent flex items-center gap-2">
            <FireIcon className="w-6 h-6 sm:w-7 sm:h-7 text-amber-600" />
            Generator Bill
          </h1>
          <p className="text-xs sm:text-sm text-gray-500 mt-1">
            Log daily generator ON/OFF hours and monthly diesel litres consumed per hostel
          </p>
        </div>

        <Link
          to="/admin/dashboard/rooms/settings"
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium text-gray-700 bg-white border border-gray-200 rounded-lg hover:bg-gray-50 shadow-sm self-start sm:self-auto"
        >
          <Cog6ToothIcon className="w-4 h-4 text-gray-500" />
          Diesel &amp; Rate Settings
        </Link>
      </div>

      {loadingSettings ? (
        <div className="bg-white rounded-lg shadow-sm p-8 text-center text-sm text-gray-500">
          Loading generator billing settings...
        </div>
      ) : !dieselConfig.enabled ? (
        <div className="bg-white rounded-lg shadow-sm border border-amber-200 p-6 sm:p-8 text-center">
          <FireIcon className="w-10 h-10 text-amber-500 mx-auto mb-3" />
          <h2 className="text-base sm:text-lg font-semibold text-gray-900">
            Diesel / Generator Billing is Disabled
          </h2>
          <p className="text-xs sm:text-sm text-gray-600 mt-1 max-w-md mx-auto">
            Enable Diesel / Generator Billing and configure the per-litre rate in Rooms Settings to start logging generator hours and diesel consumption.
          </p>
          <Link
            to="/admin/dashboard/rooms/settings"
            className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-amber-600 rounded-lg hover:bg-amber-700 transition-colors"
          >
            <Cog6ToothIcon className="w-4 h-4" />
            Go to Rooms Settings
          </Link>
        </div>
      ) : (
        <div className="bg-white rounded-lg shadow-sm p-3 sm:p-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 mb-2">
            <div>
              <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">Hostel</label>
              <select
                value={selectedHostel}
                onChange={(e) => setSelectedHostel(e.target.value)}
                className="w-full px-3 py-2 text-xs sm:text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-amber-500 bg-white"
              >
                <option value="">Select Hostel</option>
                {hostels.map((h) => (
                  <option key={h._id} value={h._id}>
                    {h.name}{h.code ? ` (${h.code})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs sm:text-sm font-medium text-gray-700 mb-1">Billing Month</label>
              <input
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="w-full px-3 py-2 text-xs sm:text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-amber-500 bg-white"
              />
            </div>
          </div>

          <DieselGeneratorCard
            month={month}
            hostelId={selectedHostel}
            requireHostel
            dieselConfig={dieselConfig}
            generatorBill={generatorBill}
            loading={loadingBill}
            submitting={savingBill}
            onSaveBulkEntries={handleSaveBulkEntries}
            onSaveOverallLitres={handleSaveOverallLitres}
          />
        </div>
      )}
    </div>
  );
};

export default GeneratorBillPage;
