import React, { useEffect, useState } from 'react';
import { Shield, Store, Users, CheckCircle2, Smartphone, Download } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { StoreSettings, saveStoreSettings } from '../config/storeConfig';

interface StaffMember {
  id: string;
  email: string;
  full_name: string;
  role: 'cashier' | 'manager';
  created_at: string;
}

interface ManagementPanelProps {
  mode: 'staff' | 'settings';
  currentUserId?: string;
  storeSettings: StoreSettings;
  onUpdateSettings: (next: StoreSettings) => void;
  canInstallApp: boolean;
  onTriggerInstall: () => void;
}

export function ManagementPanel({
  mode,
  currentUserId,
  storeSettings,
  onUpdateSettings,
  canInstallApp,
  onTriggerInstall,
}: ManagementPanelProps) {
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [loadingStaff, setLoadingStaff] = useState(false);
  const [form, setForm] = useState<StoreSettings>(storeSettings);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setForm(storeSettings);
  }, [storeSettings]);

  useEffect(() => {
    if (mode !== 'staff' || !supabase) return;
    setLoadingStaff(true);
    supabase
      .from('staff_profiles')
      .select('*')
      .order('created_at', { ascending: true })
      .then(({ data }) => {
        if (data) setStaff(data as StaffMember[]);
        setLoadingStaff(false);
      });
  }, [mode]);

  const handleRoleToggle = async (member: StaffMember) => {
    if (!supabase || member.id === currentUserId) return;
    const nextRole = member.role === 'manager' ? 'cashier' : 'manager';
    const { error } = await supabase
      .from('staff_profiles')
      .update({ role: nextRole })
      .eq('id', member.id);

    if (!error) {
      setStaff((prev) =>
        prev.map((m) => (m.id === member.id ? { ...m, role: nextRole } : m))
      );
    }
  };

  const handleSaveStore = (e: React.FormEvent) => {
    e.preventDefault();
    saveStoreSettings(form);
    onUpdateSettings(form);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 3000);
  };

  if (mode === 'staff') {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Users className="w-5 h-5 text-emerald-800" /> Staff Accounts & Permissions
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Staff can register on the login screen; promote or demote Cashier and Manager access here.
            </p>
          </div>
        </div>

        {loadingStaff ? (
          <p className="text-sm text-slate-500 py-6">Loading staff accounts...</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500">
                  <th className="py-2.5 px-3">Staff Name</th>
                  <th className="py-2.5 px-3">Email</th>
                  <th className="py-2.5 px-3">Role</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {staff.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50">
                    <td className="py-3 px-3 font-semibold text-slate-900">
                      {m.full_name} {m.id === currentUserId && <span className="text-xs text-emerald-700">(You)</span>}
                    </td>
                    <td className="py-3 px-3 text-slate-600">{m.email}</td>
                    <td className="py-3 px-3">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold uppercase ${
                          m.role === 'manager'
                            ? 'bg-emerald-100 text-emerald-900'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        <Shield className="w-3 h-3" /> {m.role}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right">
                      {m.id === currentUserId ? (
                        <span className="text-xs text-slate-400">Active Manager</span>
                      ) : (
                        <button
                          onClick={() => handleRoleToggle(m)}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 text-white hover:bg-emerald-900 transition"
                        >
                          Make {m.role === 'manager' ? 'Cashier' : 'Manager'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <form
        onSubmit={handleSaveStore}
        className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-sm space-y-4"
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Store className="w-5 h-5 text-emerald-800" /> Store & Receipt Branding
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Customize business details printed on customer receipts and headers.
            </p>
          </div>
          {savedNotice && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full">
              <CheckCircle2 className="w-4 h-4" /> Saved
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Business Name</label>
            <input
              type="text"
              value={form.businessName}
              onChange={(e) => setForm({ ...form, businessName: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Contact Phone</label>
            <input
              type="text"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Location / Address</label>
            <input
              type="text"
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Tax / VAT Rate (%)</label>
            <input
              type="number"
              step="0.1"
              min="0"
              max="50"
              value={form.taxRatePercent}
              onChange={(e) => setForm({ ...form, taxRatePercent: Number(e.target.value) })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Receipt Footer Message</label>
          <textarea
            rows={2}
            value={form.receiptFooter}
            onChange={(e) => setForm({ ...form, receiptFooter: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
        </div>

        <button
          type="submit"
          className="px-5 py-2.5 rounded-xl bg-emerald-900 hover:bg-emerald-800 text-white text-xs font-bold transition"
        >
          Save Store Settings
        </button>
      </form>

      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-sm flex flex-col justify-between space-y-4">
        <div>
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Smartphone className="w-5 h-5 text-emerald-800" /> Phone & Tablet App
          </h3>
          <p className="text-xs text-slate-600 mt-2 leading-relaxed">
            Install <strong>Derra POS</strong> on your phone or tablet for full-screen register access without browser address bars:
          </p>
          <ul className="text-xs text-slate-600 mt-3 space-y-1.5 list-disc pl-4">
            <li><strong>Android (Chrome):</strong> Tap the menu (⋮) → <em>Install app</em> or <em>Add to Home screen</em>.</li>
            <li><strong>iPhone / iPad (Safari):</strong> Tap <em>Share</em> → <em>Add to Home Screen</em>.</li>
          </ul>
        </div>

        {canInstallApp && (
          <button
            type="button"
            onClick={onTriggerInstall}
            className="w-full py-2.5 px-4 rounded-xl bg-emerald-900 hover:bg-emerald-800 text-white text-xs font-bold flex items-center justify-center gap-2 transition"
          >
            <Download className="w-4 h-4" /> Install Derra POS App Now
          </button>
        )}
      </div>
    </div>
  );
}
