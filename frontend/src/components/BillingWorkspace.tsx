import { useEffect, useState } from 'react';
import { CreditCard, CheckCircle2, Package, RefreshCw, Calendar, History } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { api } from '../lib/api';
import { formatCurrency } from '../lib/currency';

interface Payment {
  id: string;
  amount: number;
  status: string;
  date: string;
  providerTxId?: string;
}

interface BillingStatus {
  plan: string;
  status: string;
  subscriptionEndsAt: string | null;
  recentPayments: Payment[];
  /** Online card payment is set up on the server. */
  paymentsEnabled?: boolean;
}

/** "ENTERPRISE" -> "Enterprise" */
const readable = (value?: string | null) =>
  value ? value.charAt(0).toUpperCase() + value.slice(1).toLowerCase().replace(/_/g, ' ') : '';

const formatDate = (value: string) =>
  new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

export const BillingWorkspace = () => {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [billingStatus, setBillingStatus] = useState<BillingStatus | null>(null);
  const [checkoutLoading, setCheckoutLoading] = useState(false);

  const fetchStatus = async () => {
    try {
      const { data } = await api.get<BillingStatus>('/billing/status');
      setBillingStatus(data);
      setLoadError(false);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStatus();
  }, []);

  const handleSubscribe = async () => {
    setCheckoutLoading(true);
    try {
      const { data } = await api.post('/billing/checkout');

      const options = {
        key: data.keyId,
        subscription_id: data.subscriptionId,
        name: "CMMS JURIC",
        description: "Enterprise Subscription",
        handler: function () {
          // Razorpay confirms the payment through a webhook; refresh shortly after.
          toast.success('Payment received. Updating your plan...');
          setTimeout(fetchStatus, 3000);
        },
        theme: {
          color: "#4f46e5",
        },
      };

      // @ts-ignore
      const rzp = new window.Razorpay(options);
      rzp.open();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Could not start the payment');
    } finally {
      setCheckoutLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="p-8 flex justify-center text-gray-500">
        <RefreshCw className="h-8 w-8 animate-spin text-indigo-500" />
      </div>
    );
  }

  if (loadError || !billingStatus) {
    return (
      <div className="max-w-4xl space-y-4">
        <h2 className="text-xl font-bold text-gray-900">Billing & Subscription</h2>
        <div className="bg-white border border-gray-200 rounded-xl p-6 text-sm text-gray-600">
          Your plan details could not be loaded. Only company admins can see this page.
          <button onClick={() => { setLoading(true); fetchStatus(); }} className="ml-2 text-indigo-600 font-medium hover:underline">
            Try again
          </button>
        </div>
      </div>
    );
  }

  const endsAt = billingStatus.subscriptionEndsAt ? new Date(billingStatus.subscriptionEndsAt) : null;
  const expired = endsAt !== null && endsAt <= new Date();
  const isActive = billingStatus.status === 'ACTIVE' && !expired;
  const isTrial = billingStatus.status === 'TRIALING' && !expired;
  const statusLabel = isActive ? 'Active' : isTrial ? 'In trial' : expired ? 'Expired' : readable(billingStatus.status) || 'Not active';
  const planName = readable(billingStatus.plan) || 'No plan';
  const canPayOnline = Boolean(billingStatus.paymentsEnabled) && !isActive;

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h2 className="text-xl font-bold text-gray-900">Billing & Subscription</h2>
        <p className="text-gray-500 text-sm mt-1">Your plan and payment history.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Current Plan Card */}
        <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2 bg-indigo-100 text-indigo-600 rounded-lg">
              <Package size={24} />
            </div>
            <div>
              <h3 className="font-bold text-gray-900">Current plan</h3>
              <p className="text-sm text-gray-500">{planName}</p>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex justify-between text-sm">
              <span className="text-gray-500">Status</span>
              <span className={`font-medium ${isActive || isTrial ? 'text-green-600' : 'text-amber-600'}`}>
                {statusLabel}
              </span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-500">{isTrial ? 'Trial ends' : expired ? 'Ended on' : 'Valid until'}</span>
              <span className="font-medium text-gray-900">{endsAt ? formatDate(endsAt.toISOString()) : 'No end date'}</span>
            </div>
          </div>

          {canPayOnline && (
            <button
              onClick={handleSubscribe}
              disabled={checkoutLoading}
              className="mt-6 w-full flex items-center justify-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-lg font-medium hover:bg-indigo-700 disabled:opacity-50 transition-colors"
            >
              <CreditCard size={18} />
              {checkoutLoading ? 'Preparing Checkout...' : 'Subscribe to Enterprise'}
            </button>
          )}
          {!isActive && !canPayOnline && (
            <p className="mt-6 text-[13px] text-gray-500">To renew or change your plan, contact your CMMS Juric account manager.</p>
          )}
        </div>

        {/* Info Card */}
        <div className="bg-gradient-to-br from-indigo-50 to-blue-50 border border-indigo-100 rounded-xl p-6 shadow-sm">
          <h3 className="font-bold text-indigo-900 mb-2">Enterprise Plan Features</h3>
          <ul className="space-y-3 text-sm text-indigo-800">
            <li className="flex items-center gap-2"><CheckCircle2 size={16} className="text-indigo-600"/> Unlimited Work Orders</li>
            <li className="flex items-center gap-2"><CheckCircle2 size={16} className="text-indigo-600"/> Full Asset & Inventory Management</li>
            <li className="flex items-center gap-2"><CheckCircle2 size={16} className="text-indigo-600"/> Advanced Analytics & Reporting</li>
            <li className="flex items-center gap-2"><CheckCircle2 size={16} className="text-indigo-600"/> Priority Support</li>
          </ul>
        </div>
      </div>

      {/* Billing History */}
      <div className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-200 bg-gray-50 flex items-center gap-2">
          <History size={18} className="text-gray-500" />
          <h3 className="font-bold text-gray-900">Billing History</h3>
        </div>

        {billingStatus.recentPayments.length === 0 ? (
          <div className="p-8 text-center text-gray-500">
            <Calendar className="mx-auto h-8 w-8 text-gray-300 mb-2" />
            <p>No payments recorded yet.</p>
          </div>
        ) : (
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50 text-xs text-gray-500">
                <th className="px-6 py-3 font-medium">Date</th>
                <th className="px-6 py-3 font-medium">Amount</th>
                <th className="px-6 py-3 font-medium">Status</th>
                <th className="px-6 py-3 font-medium">Reference</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 text-sm">
              {billingStatus.recentPayments.map((payment) => (
                <tr key={payment.id} className="hover:bg-gray-50">
                  <td className="px-6 py-4 text-gray-900">{formatDate(payment.date)}</td>
                  <td className="px-6 py-4 font-medium">{formatCurrency(payment.amount, 'INR')}</td>
                  <td className="px-6 py-4">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold ${
                      payment.status === 'SUCCESS' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                    }`}>
                      {readable(payment.status)}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-gray-500">{payment.providerTxId || 'N/A'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
