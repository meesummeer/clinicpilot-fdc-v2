import { useEffect, useMemo, useState } from 'react';
import { supabase, fetchAllRows } from '../lib/supabaseClient';
import { formatDate, formatMoney, startOfMonthKarachi, todayKarachi, EXPENSE_CATEGORY_LABELS } from '../lib/format';
import { withCardFeeExpenses } from '../lib/billing';
import ExpenseForm from '../components/ExpenseForm';
import EditExpenseModal from '../components/EditExpenseModal';

export default function Expenses({ profile }) {
  const canManage = profile?.role === 'admin' || (profile?.role === 'csr' && profile?.has_expenses_access === true);

  const [expenses, setExpenses] = useState([]);
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dateFrom, setDateFrom] = useState(startOfMonthKarachi());
  const [dateTo, setDateTo] = useState(todayKarachi());
  const [editExpense, setEditExpense] = useState(null);

  useEffect(() => {
    load();
  }, []);

  async function load() {
    setLoading(true);
    const [{ data, error }, { data: pay, error: payErr }] = await Promise.all([
      fetchAllRows(() => supabase.from('expenses').select('*').order('expense_date', { ascending: false })),
      fetchAllRows(() => supabase.from('payments').select('id, amount, paid_at, payment_method')),
    ]);
    if (error) console.error(error);
    if (payErr) console.error(payErr);
    setExpenses(data || []);
    setPayments(pay || []);
    setLoading(false);
  }

  // Card fees are an expense the clinic pays the bank. They are derived from the
  // payments (read-only 'Card Fee' rows), never stored in the expenses table.
  const allExpenses = useMemo(() => withCardFeeExpenses(expenses, payments), [expenses, payments]);
  const periodExpenses = useMemo(
    () => allExpenses.filter((x) => x.expense_date >= dateFrom && x.expense_date <= dateTo),
    [allExpenses, dateFrom, dateTo]
  );

  const totals = useMemo(() => {
    const byCategory = {
      general: 0,
      salary: 0,
      utility: 0,
      miscellaneous: 0,
      doctors_share: 0,
      lab: 0,
      material: 0,
      card_fee: 0,
    };
    let total = 0;
    for (const x of periodExpenses) {
      const amt = Number(x.amount) || 0;
      total += amt;
      if (byCategory[x.category] != null) byCategory[x.category] += amt;
    }
    return { total, ...byCategory };
  }, [periodExpenses]);

  if (!canManage) {
    return (
      <section id="expensesSection" className="pane active">
        <div className="card empty-state">You don't have access to Expenses. Ask Dr. Faseeh to grant it.</div>
      </section>
    );
  }

  return (
    <section id="expensesSection" className="pane active">
      <div className="card billing-toolbar toolbar-row">
        <div className="toolbar-left">
          <label className="sort-toggle">
            From
            <input type="date" className="input-month" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
          </label>
          <label className="sort-toggle">
            To
            <input type="date" className="input-month" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
          </label>
        </div>
      </div>

      <div className="billing-kpis kpi-grid-3 card">
        <div className="kpi-card">
          <span className="kpi-label">Total</span>
          <span className="kpi-value">{loading ? '—' : formatMoney(totals.total)}</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">General</span>
          <span className="kpi-value">{loading ? '—' : formatMoney(totals.general)}</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Salary</span>
          <span className="kpi-value">{loading ? '—' : formatMoney(totals.salary)}</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Utility Bills</span>
          <span className="kpi-value">{loading ? '—' : formatMoney(totals.utility)}</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Miscellaneous</span>
          <span className="kpi-value">{loading ? '—' : formatMoney(totals.miscellaneous)}</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Doctor's Share</span>
          <span className="kpi-value">{loading ? '—' : formatMoney(totals.doctors_share)}</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Lab</span>
          <span className="kpi-value">{loading ? '—' : formatMoney(totals.lab)}</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Material</span>
          <span className="kpi-value">{loading ? '—' : formatMoney(totals.material)}</span>
        </div>
        <div className="kpi-card" title="1.4% bank fee on card payments. Calculated automatically from the payments, so it can't be edited here.">
          <span className="kpi-label">Card Fees</span>
          <span className="kpi-value">{loading ? '—' : formatMoney(totals.card_fee)}</span>
        </div>
      </div>

      <div className="card">
        <ExpenseForm profile={profile} onSaved={load} />
      </div>

      <div className="card billing-table-card">
        <div className="table-scroll">
          <table className="billing-table">
            <thead>
              <tr><th>Date</th><th>Category</th><th>Description</th><th>Amount</th><th></th></tr>
            </thead>
            <tbody>
              {periodExpenses.map((x) => (
                <tr key={x.id}>
                  <td>{formatDate(`${x.expense_date}T12:00:00+05:00`)}</td>
                  <td>{EXPENSE_CATEGORY_LABELS[x.category] || x.category}</td>
                  <td>{x.description || '—'}</td>
                  <td>{formatMoney(x.amount)}</td>
                  <td>
                    {x.auto ? (
                      <span className="kpi-note" title="Calculated from card payments. Edit the payment to change it.">Auto</span>
                    ) : (
                      <button type="button" className="btn btn-secondary btn-small" onClick={() => setEditExpense(x)}>
                        Edit
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {!loading && periodExpenses.length === 0 && (
                <tr><td colSpan={5} className="empty-state">No expenses in this period.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {editExpense && (
        <EditExpenseModal
          expense={editExpense}
          onClose={() => setEditExpense(null)}
          onSaved={() => { setEditExpense(null); load(); }}
        />
      )}
    </section>
  );
}
