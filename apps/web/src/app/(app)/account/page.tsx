"use client";

import { LogOut, ShieldAlert, Plus, X, Eye, EyeOff, Loader2, CheckCircle, AlertCircle, Trash2, Edit2, Wifi, WifiOff } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useEffect } from "react";
import { PageHeader } from "@/components/page-header";
import { useSession } from "@/components/session";
import { ThemeToggle } from "@/components/theme-toggle";
import { api, isApiError } from "@/lib/api";

const EXCHANGES = [
  {
    id: "indodax",
    name: "Indodax",
    image: "/images/exchanges/indodax.png",
    description: "Indonesian spot exchange (workshop data source)",
    badge: "Workshop data",
    available: true,
  },
  {
    id: "binance",
    name: "Binance",
    image: "/images/exchanges/binance.png",
    description: "Global spot & futures",
    badge: "Coming soon",
    available: false,
  },
  {
    id: "gate",
    name: "Gate.io",
    image: "/images/exchanges/gate.png",
    description: "Spot, futures & options",
    badge: "Coming soon",
    available: false,
  },
  {
    id: "hyperliquid",
    name: "Hyperliquid",
    image: "/images/exchanges/hyperliquid.png",
    description: "Perpetuals DEX on L1",
    badge: "Coming soon",
    available: false,
  },
] as const;

type ExchangeConnection = {
  id: string;
  exchange: "indodax";
  apiKey: string;
  permissions: string[];
  isActive: boolean;
  lastSyncAt: string | null;
  lastSyncError: string | null;
  createdAt: string;
  updatedAt: string;
};

export default function AccountPage() {
  const { user, refresh } = useSession();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [editingConnection, setEditingConnection] = useState<ExchangeConnection | null>(null);
  const [connections, setConnections] = useState<ExchangeConnection[]>([]);
  const [loadingConnections, setLoadingConnections] = useState(true);

  // Form state
  const [apiKey, setApiKey] = useState("");
  const [apiSecret, setApiSecret] = useState("");
  const [showSecret, setShowSecret] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formPending, setFormPending] = useState(false);
  const [testingConnection, setTestingConnection] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);

  async function loadConnections() {
    try {
      const response = await api.listExchangeConnections();
      setConnections(response.items);
    } catch (cause) {
      console.error("Failed to load connections:", cause);
    } finally {
      setLoadingConnections(false);
    }
  }

  useEffect(() => {
    loadConnections();
  }, []);

  async function signOut() {
    setPending(true);
    setError(null);
    try {
      await api.signOut();
      await refresh();
      router.replace("/sign-in");
    } catch (cause) {
      setError(isApiError(cause) ? cause.message : "Could not sign out.");
    } finally {
      setPending(false);
    }
  }

  function openAddModal() {
    setEditingConnection(null);
    setApiKey("");
    setApiSecret("");
    setFormError(null);
    setTestResult(null);
    setShowModal(true);
  }

  function openEditModal(connection: ExchangeConnection) {
    setEditingConnection(connection);
    setApiKey("");
    setApiSecret("");
    setFormError(null);
    setTestResult(null);
    setShowModal(true);
  }

  function closeModal() {
    setShowModal(false);
    setEditingConnection(null);
    setApiKey("");
    setApiSecret("");
    setFormError(null);
    setTestResult(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setFormPending(true);
    try {
      if (editingConnection) {
        await api.updateExchangeConnection(editingConnection.id, {
          apiKey: apiKey || undefined,
          apiSecret: apiSecret || undefined,
        });
      } else {
        await api.createExchangeConnection({
          exchange: "indodax",
          apiKey,
          apiSecret,
          permissions: ["read"],
        });
      }
      await loadConnections();
      closeModal();
    } catch (cause) {
      setFormError(isApiError(cause) ? cause.message : "Failed to save connection.");
    } finally {
      setFormPending(false);
    }
  }

  async function handleTest(connectionId: string) {
    setTestingConnection(connectionId);
    setTestResult(null);
    try {
      const result = await api.testExchangeConnection(connectionId);
      setTestResult({ success: result.success, message: result.message });
      await loadConnections();
    } catch (cause) {
      setTestResult({ success: false, message: isApiError(cause) ? cause.message : "Test failed." });
    } finally {
      setTestingConnection(null);
    }
  }

  async function handleDelete(connectionId: string) {
    if (!confirm("Are you sure you want to disconnect this exchange?")) return;
    setFormPending(true);
    try {
      await api.deleteExchangeConnection(connectionId);
      await loadConnections();
    } catch (cause) {
      setError(isApiError(cause) ? cause.message : "Failed to delete connection.");
    } finally {
      setFormPending(false);
    }
  }

  const indodaxConnection = connections.find((c) => c.exchange === "indodax");

  return (
    <div className="page narrow">
      <PageHeader
        title="Account"
        description="Session, theme, and safety information for this workshop account."
      />
      {error ? (
        <div className="notice notice-error" role="alert" style={{ marginBottom: 12 }}>
          {error}
        </div>
      ) : null}
      <div className="card">
        <div className="card-body stack">
          <dl className="kv">
            <dt>Email</dt>
            <dd>{user?.email ?? "—"}</dd>
            <dt>Name</dt>
            <dd>{user?.name ?? "—"}</dd>
            <dt>Account type</dt>
            <dd>{user?.isDemo ? "Seeded demo account" : "Workshop participant"}</dd>
            <dt>Session</dt>
            <dd>HTTP-only cookie · expires after 14 days</dd>
          </dl>
          <div className="divider" />
          <div className="row-between">
            <div>
              <h3 style={{ fontSize: 14 }}>Theme</h3>
              <p className="small muted">Light is the default. Your choice is stored locally.</p>
            </div>
            <ThemeToggle />
          </div>
          <div className="divider" />
          <div className="row-between">
            <div>
              <h3 style={{ fontSize: 14 }}>Simulation only</h3>
              <p className="small muted">
                No exchange keys, live orders, custody, leverage, or shorting. Every result is a
                historical simulation.
              </p>
            </div>
            <ShieldAlert size={16} aria-hidden className="muted" />
          </div>
          <div className="divider" />
          <div>
            <div className="row-between" style={{ marginBottom: 12 }}>
              <div>
                <h3 style={{ fontSize: 14 }}>Exchange connections</h3>
                <p className="small muted">
                  Connect your Indodax API keys to enable live data pulling and paper trading.
                </p>
              </div>
              {!indodaxConnection && (
                <button type="button" className="btn btn-primary" onClick={openAddModal} disabled={formPending}>
                  <Plus size={15} aria-hidden /> Connect Indodax
                </button>
              )}
            </div>

            {/* Connected Accounts Section */}
            {indodaxConnection ? (
              <div className="card" style={{ background: "var(--surface-2)", border: "1px solid var(--border)" }}>
                <div className="card-body stack" style={{ gap: 12 }}>
                  <div className="row-between" style={{ alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                    <div className="row" style={{ alignItems: "center", gap: 12 }}>
                      <img
                        src="/images/exchanges/indodax.png"
                        alt=""
                        aria-hidden
                        style={{ width: 32, height: 32, borderRadius: 6 }}
                      />
                      <div>
                        <strong style={{ fontSize: 16 }}>Indodax</strong>
                        <div className="row" style={{ gap: 8, marginTop: 4, alignItems: "center" }}>
                          <span
                            className={`badge ${indodaxConnection.isActive ? "badge-positive" : "badge-accent"}`}
                          >
                            {indodaxConnection.isActive ? "Connected" : "Disconnected"}
                          </span>
                          {indodaxConnection.lastSyncAt && (
                            <span className="badge badge-neutral">
                              <Wifi size={12} aria-hidden style={{ marginRight: 4 }} />
                              Last sync: {new Date(indodaxConnection.lastSyncAt).toLocaleString()}
                            </span>
                          )}
                          {indodaxConnection.lastSyncError && (
                            <span className="badge badge-negative">
                              <AlertCircle size={12} aria-hidden style={{ marginRight: 4 }} />
                              {indodaxConnection.lastSyncError}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="row" style={{ gap: 8 }}>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => handleTest(indodaxConnection.id)}
                        disabled={testingConnection === indodaxConnection.id || formPending}
                      >
                        {testingConnection === indodaxConnection.id ? (
                          <Loader2 size={15} aria-hidden className="spin" />
                        ) : (
                          <>
                            <Wifi size={15} aria-hidden /> Test
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => openEditModal(indodaxConnection)}
                        disabled={formPending}
                      >
                        <Edit2 size={15} aria-hidden /> Edit
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-danger"
                        onClick={() => handleDelete(indodaxConnection.id)}
                        disabled={formPending}
                      >
                        <Trash2 size={15} aria-hidden /> Disconnect
                      </button>
                    </div>
                  </div>
                  <div className="kv" style={{ fontSize: 13 }}>
                    <dt>API Key</dt>
                    <dd className="row" style={{ gap: 8, alignItems: "center" }}>
                      <code style={{ flex: 1, wordBreak: "break-all" }}>{indodaxConnection.apiKey}</code>
                    </dd>
                    <dt>Permissions</dt>
                    <dd>{indodaxConnection.permissions.join(", ") || "read"}</dd>
                    <dt>Created</dt>
                    <dd>{new Date(indodaxConnection.createdAt).toLocaleString()}</dd>
                    {indodaxConnection.updatedAt !== indodaxConnection.createdAt && (
                      <>
                        <dt>Updated</dt>
                        <dd>{new Date(indodaxConnection.updatedAt).toLocaleString()}</dd>
                      </>
                    )}
                  </div>
                  {testResult && (
                    <div
                      className={`notice ${testResult.success ? "notice-success" : "notice-error"}`}
                      role="alert"
                      style={{ marginTop: 8 }}
                    >
                      {testResult.success ? (
                        <>
                          <CheckCircle size={15} aria-hidden style={{ marginRight: 8 }} />
                          {testResult.message}
                        </>
                      ) : (
                        <>
                          <AlertCircle size={15} aria-hidden style={{ marginRight: 8 }} />
                          {testResult.message}
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <p className="small muted" style={{ marginBottom: 12 }}>
                No exchange connected. Click "Connect Indodax" to add your API credentials.
              </p>
            )}

            {/* Available Exchanges Grid */}
            <div className="grid-4" style={{ marginTop: 16 }}>
              {EXCHANGES.map((ex) => (
                <button
                  key={ex.id}
                  type="button"
                  className="conn-card"
                  disabled={!ex.available || (ex.id === "indodax" && !!indodaxConnection)}
                  onClick={ex.id === "indodax" && !indodaxConnection ? openAddModal : undefined}
                >
                  {/* biome-ignore lint/performance/noImgElement: static brand logo served from /public at a fixed intrinsic size */}
                  <img className="conn-logo" src={ex.image} alt="" aria-hidden />
                  <strong className="conn-name">{ex.name}</strong>
                  {ex.available ? <span className="conn-desc">{ex.description}</span> : null}
                  <span className={`badge ${ex.available ? "badge-positive" : "badge-accent"}`}>
                    {ex.id === "indodax" && indodaxConnection ? "Connected" : ex.badge}
                  </span>
                </button>
              ))}
            </div>
          </div>
          <div className="divider" />
          <button type="button" className="btn btn-danger" onClick={signOut} disabled={pending}>
            <LogOut size={15} aria-hidden /> {pending ? "Signing out…" : "Sign out"}
          </button>
        </div>
      </div>

      {/* Add/Edit Exchange Modal */}
      {showModal && (
        <div className="modal-overlay" onClick={closeModal} role="dialog" aria-modal="true" aria-labelledby="modal-title">
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 id="modal-title" style={{ margin: 0, fontSize: 16 }}>
                {editingConnection ? "Edit Indodax Connection" : "Connect Indodax"}
              </h3>
              <button type="button" className="modal-close" onClick={closeModal} aria-label="Close">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSubmit}>
              <div className="modal-body stack" style={{ gap: 16 }}>
                {formError && (
                  <div className="notice notice-error" role="alert" style={{ fontSize: 13 }}>
                    {formError}
                  </div>
                )}
                {testResult && !formPending && (
                  <div
                    className={`notice ${testResult.success ? "notice-success" : "notice-error"}`}
                    role="alert"
                    style={{ fontSize: 13 }}
                  >
                    {testResult.success ? (
                      <>
                        <CheckCircle size={14} aria-hidden style={{ marginRight: 8 }} />
                        {testResult.message}
                      </>
                    ) : (
                      <>
                        <AlertCircle size={14} aria-hidden style={{ marginRight: 8 }} />
                        {testResult.message}
                      </>
                    )}
                  </div>
                )}
                <div className="stack" style={{ gap: 8 }}>
                  <label htmlFor="apiKey" style={{ fontSize: 13, fontWeight: 500 }}>
                    API Key
                  </label>
                  <input
                    id="apiKey"
                    type="text"
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder={editingConnection ? "Leave blank to keep current" : "Enter your Indodax API Key"}
                    required={!editingConnection}
                    disabled={formPending}
                    style={{ padding: "10px 12px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--surface)", fontSize: 13 }}
                    autoComplete="off"
                  />
                  <p className="small muted">
                    Get your API key from <a href="https://indodax.com/trade_api" target="_blank" rel="noopener noreferrer">indodax.com/trade_api</a>
                  </p>
                </div>
                <div className="stack" style={{ gap: 8 }}>
                  <label htmlFor="apiSecret" style={{ fontSize: 13, fontWeight: 500 }}>
                    API Secret
                  </label>
                  <div className="row" style={{ gap: 8 }}>
                    <input
                      id="apiSecret"
                      type={showSecret ? "text" : "password"}
                      value={apiSecret}
                      onChange={(e) => setApiSecret(e.target.value)}
                      placeholder={editingConnection ? "Leave blank to keep current" : "Enter your Indodax API Secret"}
                      required={!editingConnection}
                      disabled={formPending}
                      style={{ flex: 1, padding: "10px 12px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--surface)", fontSize: 13 }}
                      autoComplete="off"
                    />
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => setShowSecret(!showSecret)}
                      style={{ padding: "10px", minWidth: 44 }}
                      aria-label={showSecret ? "Hide secret" : "Show secret"}
                    >
                      {showSecret ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                  <p className="small muted">
                    The secret is only shown once by Indodax. It will be encrypted and stored securely.
                  </p>
                </div>
                <div className="row" style={{ justifyContent: "flex-end", gap: 8, marginTop: 8 }}>
                  <button type="button" className="btn btn-secondary" onClick={closeModal} disabled={formPending}>
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary" disabled={formPending}>
                    {formPending ? <Loader2 size={15} aria-hidden className="spin" /> : editingConnection ? "Save Changes" : "Connect"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      <p className="tiny faint" style={{ marginTop: 16 }}>
        Need help during the workshop? Ask the facilitator. Include the request ID shown in an error
        if one appears.
      </p>
    </div>
  );
}