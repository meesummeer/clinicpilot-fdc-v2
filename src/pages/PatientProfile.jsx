import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabaseClient';
import { formatDate, formatDateTime, formatDuration, formatMoney, formatTime, PAYMENT_METHOD_LABELS } from '../lib/format';
import { describeVisitsError, stars } from '../lib/visits';
import { openPortal } from '../lib/portal';
import { invoiceNet, invoicePaid, invoiceDue, invoiceStatus, groupPaymentsByInvoice, cardFee } from '../lib/billing';
import PatientDrawer from '../components/PatientDrawer';
import PatientIdCard from '../components/PatientIdCard';
import InvoiceForm from '../components/InvoiceForm';
import PaymentModal from '../components/PaymentModal';
import EditInvoiceModal from '../components/EditInvoiceModal';
import EditPaymentModal from '../components/EditPaymentModal';
import InvoiceViewModal from '../components/InvoiceViewModal';

export default function PatientProfile({ profile }) {
  const { id } = useParams();
  const navigate = useNavigate();

  const [patient, setPatient] = useState(null);
  const [invoices, setInvoices] = useState([]);
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('profile');
  const [visits, setVisits] = useState(null);
  const [visitsError, setVisitsError] = useState('');
  const [editOpen, setEditOpen] = useState(false);
  const [payModalInvoice, setPayModalInvoice] = useState(null);
  const [editInvoice, setEditInvoice] = useState(null);
  const [editPayment, setEditPayment] = useState(null);
  const [viewInvoice, setViewInvoice] = useState(null);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function load() {
    setLoading(true);
    const [{ data: p, error: pErr }, { data: inv, error: invErr }, { data: pay, error: payErr }] = await Promise.all([
      supabase.from('patients').select('*').eq('id', id).single(),
      supabase.from('invoices').select('*').eq('patient_id', id).order('created_at', { ascending: false }),
      supabase.from('payments').select('*').eq('patient_id', id).order('paid_at', { ascending: false }),
    ]);
    if (pErr) console.error(pErr);
    if (invErr) console.error(invErr);
    if (payErr) console.error(payErr);
    setPatient(p || null);
    setInvoices(inv || []);
    setPayments(pay || []);
    setLoading(false);
  }

  // Visit history loads on first open of the Visits tab, so a missing visits
  // table can never break the rest of the profile.
  useEffect(() => {
    if (tab !== 'visits' || visits !== null) return;
    supabase
      .from('visits')
      .select('*')
      .eq('patient_id', id)
      .order('checked_in_at', { ascending: false })
      .then(({ data, error }) => {
        if (error) setVisitsError(describeVisitsError(error));
        setVisits(data || []);
      });
  }, [tab, visits, id]);

  // Visit deletes are written to audit_log by the database (rating and comment
  // included). RLS can refuse a delete without an error, so confirm a row went.
  async function handleDeleteVisit(visit) {
    const extra = visit.feedback_rating || visit.feedback_comment ? ' and its feedback' : '';
    if (!window.confirm(`Delete this visit${extra}? This cannot be undone.`)) return;
    const { data, error } = await supabase.from('visits').delete().eq('id', visit.id).select('id');
    if (error) { alert(error.message); return; }
    if (!data?.length) {
      alert('Nothing was deleted. The visit may already be gone, or you may not have permission.');
      setVisits(null); // reload the real list
      return;
    }
    setVisits((list) => (list || []).filter((v) => v.id !== visit.id));
  }

  async function handleDeletePatient() {
    if (!window.confirm(`Delete ${patient.name} and all their records? This cannot be undone.`)) return;
    const { error } = await supabase.from('patients').delete().eq('id', patient.id);
    if (error) { alert(error.message); return; }
    navigate('/patients');
  }

  async function handleDeleteInvoice(invoiceId) {
    if (!window.confirm('Delete this invoice and its payments?')) return;
    const { error } = await supabase.from('invoices').delete().eq('id', invoiceId);
    if (error) { alert(error.message); return; }
    load();
  }

  async function handleDeletePayment(paymentId) {
    if (!window.confirm('Delete this payment?')) return;
    const { error } = await supabase.from('payments').delete().eq('id', paymentId);
    if (error) { alert(error.message); return; }
    load();
  }

  if (loading) return <div className="empty-state">Loading…</div>;
  if (!patient) return <div className="empty-state">Patient not found.</div>;

  const paymentsByInvoice = groupPaymentsByInvoice(payments);

  return (
    <div className="patient-profile">
      <button type="button" className="btn btn-ghost back-btn" onClick={() => navigate('/patients')}>← Back</button>
      <div className="card profile-card">
        <h2 className="profile-name">{patient.name}</h2>
        <p className="profile-sub">
          MR #{patient.mr_no} · {patient.phone || 'No phone'} {patient.address ? `· ${patient.address}` : ''}
        </p>
        <div className="tabs">
          <button type="button" className={'tab' + (tab === 'profile' ? ' active' : '')} onClick={() => setTab('profile')}>Profile</button>
          <button type="button" className={'tab' + (tab === 'billing' ? ' active' : '')} onClick={() => setTab('billing')}>Billing</button>
          <button type="button" className={'tab' + (tab === 'visits' ? ' active' : '')} onClick={() => setTab('visits')}>Visits</button>
        </div>

        {tab === 'profile' && (
          <div className="profile-grid">
            <div>
              <p><strong>Phone:</strong> {patient.phone || '—'}</p>
              <p><strong>Address:</strong> {patient.address || '—'}</p>
              <p><strong>Gender:</strong> {patient.gender || '—'}</p>
              <p><strong>Patient since:</strong> {formatDate(patient.created_at)}</p>
            </div>
            <PatientIdCard patient={patient} />
          </div>
        )}

        {tab === 'visits' && (
          <div>
            {visits === null && <div className="empty-state">Loading…</div>}
            {visitsError && <p className="form-error">{visitsError}</p>}
            {visits && visits.length === 0 && !visitsError && <div className="empty-state">No visits recorded yet.</div>}
            {visits && visits.map((v) => (
              <div className="checkin-visit" key={v.id}>
                <div className="checkin-visit__main">
                  <strong>{formatDateTime(v.checked_in_at)}</strong>
                  <div className="checkin-muted">{v.reason}</div>
                  <div className="checkin-muted">
                    {v.checked_out_at
                      ? `Out at ${formatTime(v.checked_out_at)} · ${formatDuration(new Date(v.checked_out_at) - new Date(v.checked_in_at))}`
                      : 'Still checked in'}
                  </div>
                  {v.feedback_comment && <div className="checkin-comment">“{v.feedback_comment}”</div>}
                </div>
                {v.feedback_rating && <span className="checkin-rating" aria-label={`${v.feedback_rating} out of 5`}>{stars(v.feedback_rating)}</span>}
                <button type="button" className="btn btn-danger btn-small" onClick={() => handleDeleteVisit(v)}>Delete</button>
              </div>
            ))}
          </div>
        )}

        {tab === 'billing' && (
          <div>
            <InvoiceForm patientId={patient.id} profile={profile} onSaved={load} />
            {invoices.length === 0 && <div className="empty-state">No invoices yet.</div>}
            {invoices.map((inv) => {
              const net = invoiceNet(inv);
              const paid = invoicePaid(inv, paymentsByInvoice);
              const due = invoiceDue(inv, paymentsByInvoice);
              const status = invoiceStatus(inv, paymentsByInvoice);
              const invPayments = paymentsByInvoice.get(inv.id) || [];
              return (
                <div className="invoice-block" key={inv.id}>
                  <div className="invoice-block-head">
                    <div>
                      <div className="invoice-block-title">{inv.procedure || 'Procedure not specified'}</div>
                      <div className="invoice-block-meta">
                        {formatDate(inv.created_at)} · Cost {formatMoney(inv.cost)}
                        {Number(inv.discount) > 0 && ` · Discount ${formatMoney(inv.discount)}`}
                        {Number(inv.lab_cost) > 0 && ` · Lab ${formatMoney(inv.lab_cost)}`}
                        {' · '}Net {formatMoney(net)}
                      </div>
                      {Array.isArray(inv.line_items) && inv.line_items.length > 0 && (
                        <ul className="invoice-line-items-list">
                          {inv.line_items.map((l, i) => (
                            <li key={i}>
                              <span>{l.name}</span>
                              <span>{formatMoney(l.cost)}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                      {inv.notes && <div className="invoice-notes-line">{inv.notes}</div>}
                    </div>
                    <span className={`statusBadge status-${status}`}>{status}</span>
                  </div>
                  <div className="invoice-block-meta">Paid {formatMoney(paid)} · Due {formatMoney(due)}</div>
                  {invPayments.length > 0 && (
                    <div className="payment-list">
                      {invPayments.map((p) => (
                        <div className="payment-list-row" key={p.id}>
                          <span>{formatDate(p.paid_at)} · {PAYMENT_METHOD_LABELS[p.payment_method] || p.payment_method}</span>
                          <span className="payment-list-row-end">
                            {formatMoney(p.amount)}
                            {p.payment_method === 'card' && <span className="card-fee-inline"> + {formatMoney(cardFee(p))} card fee</span>}
                            <button type="button" className="btn btn-dark btn-small" onClick={() => setEditPayment(p)}>
                              Edit
                            </button>
                            <button type="button" className="btn btn-danger btn-small" onClick={() => handleDeletePayment(p.id)}>
                              Delete
                            </button>
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="invoice-block-actions">
                    {due > 0 && (
                      <button type="button" className="btn btn-primary btn-small" onClick={() => setPayModalInvoice(inv)}>
                        Record Payment
                      </button>
                    )}
                    <button type="button" className="btn btn-secondary btn-small" onClick={() => setViewInvoice({ ...inv, patients: patient })}>
                      View Invoice
                    </button>
                    <button type="button" className="btn btn-dark btn-small" onClick={() => setEditInvoice(inv)}>
                      Edit Invoice
                    </button>
                    <button type="button" className="btn btn-danger btn-small" onClick={() => handleDeleteInvoice(inv.id)}>
                      Delete Invoice
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="pane-foot">
          <button type="button" className="btn btn-primary" onClick={() => openPortal(`?patient=${patient.id}`)}>Check in</button>
          <button type="button" className="btn btn-secondary" onClick={() => setEditOpen(true)}>Edit Patient</button>
          <button type="button" className="btn btn-danger" onClick={handleDeletePatient}>Delete Patient</button>
        </div>
      </div>

      {editOpen && (
        <PatientDrawer
          patient={patient}
          onClose={() => setEditOpen(false)}
          onSaved={() => { setEditOpen(false); load(); }}
        />
      )}

      {payModalInvoice && (
        <PaymentModal
          invoice={payModalInvoice}
          patientId={patient.id}
          due={invoiceDue(payModalInvoice, paymentsByInvoice)}
          profile={profile}
          onClose={() => setPayModalInvoice(null)}
          onSaved={() => { setPayModalInvoice(null); load(); }}
        />
      )}

      {editInvoice && (
        <EditInvoiceModal
          invoice={editInvoice}
          onClose={() => setEditInvoice(null)}
          onSaved={() => { setEditInvoice(null); load(); }}
        />
      )}

      {viewInvoice && (
        <InvoiceViewModal
          invoice={viewInvoice}
          payments={paymentsByInvoice.get(viewInvoice.id) || []}
          onClose={() => setViewInvoice(null)}
        />
      )}

      {editPayment && (
        <EditPaymentModal
          payment={editPayment}
          onClose={() => setEditPayment(null)}
          onSaved={() => { setEditPayment(null); load(); }}
        />
      )}
    </div>
  );
}
