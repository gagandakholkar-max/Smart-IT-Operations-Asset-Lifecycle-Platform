import {
  BarChart3,
  Code2,
  KeyRound,
  Laptop,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Plus,
  ShieldCheck,
  Ticket,
  Users,
  X,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useCallback, useEffect, useState } from 'react';
import { apiRequest, setAuthToken } from './api';
import { AssetsView } from './components/AssetsView';
import { AuthModal } from './components/AuthModal';
import { DirectoryView } from './components/DirectoryView';
import { JavaArchitectureView } from './components/JavaArchitectureView';
import { OverviewView } from './components/OverviewView';
import { ReportsView } from './components/ReportsView';
import { SoftwareView } from './components/SoftwareView';
import { TicketsView } from './components/TicketsView';
import type {
  AssetCategory,
  AssetRecord,
  AuthStatus,
  Department,
  Employee,
  MaintenanceRecord,
  OverviewData,
  SessionPrincipal,
  SoftwareAssignment,
  SoftwareLicense,
  Technician,
  TicketRecord,
} from './types';

type ActiveTab = 'overview' | 'assets' | 'tickets' | 'software' | 'directory' | 'reports' | 'java';

const NAV_GROUPS: Array<{
  heading: string;
  items: Array<{ id: ActiveTab; label: string; icon: typeof LayoutDashboard }>;
}> = [
  {
    heading: 'Operations',
    items: [
      { id: 'overview', label: 'Overview', icon: LayoutDashboard },
      { id: 'assets', label: 'Assets & Lifecycle', icon: Laptop },
      { id: 'tickets', label: 'Support Tickets', icon: Ticket },
    ],
  },
  {
    heading: 'Resources',
    items: [
      { id: 'software', label: 'Software Licenses', icon: KeyRound },
      { id: 'directory', label: 'People & Depts', icon: Users },
    ],
  },
  {
    heading: 'Governance',
    items: [
      { id: 'reports', label: 'Reports & Export', icon: BarChart3 },
      { id: 'java', label: 'Core Java & SQL', icon: Code2 },
    ],
  },
];

const ALL_NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items);

function BrandEmblem() {
  return (
    <svg viewBox="0 0 32 32" className="h-8 w-8 shrink-0" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#1D4ED8" />
      <path
        d="M7 21C10.5 14 21.5 14 25 21"
        stroke="#93C5FD"
        strokeWidth="2"
        strokeLinecap="round"
        fill="none"
      />
      <path d="M10 11V21M22 11V21M16 8V16" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
      <circle cx="16" cy="8" r="1.75" fill="#FFFFFF" />
    </svg>
  );
}

export default function App() {
  const prefersReducedMotion = useReducedMotion();
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [assetStatusFilter, setAssetStatusFilter] = useState('ALL');
  const [openAssetCreate, setOpenAssetCreate] = useState(false);

  const [authStatus, setAuthStatus] = useState<AuthStatus>({
    adminClaimed: true,
    envPasscodeActive: false,
    userCount: 0,
    principal: null,
  });
  const [principal, setPrincipal] = useState<SessionPrincipal | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);

  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [assets, setAssets] = useState<AssetRecord[]>([]);
  const [tickets, setTickets] = useState<TicketRecord[]>([]);
  const [maintenance, setMaintenance] = useState<MaintenanceRecord[]>([]);
  const [licenses, setLicenses] = useState<SoftwareLicense[]>([]);
  const [softwareAssignments, setSoftwareAssignments] = useState<SoftwareAssignment[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [categories, setCategories] = useState<AssetCategory[]>([]);
  const [technicians, setTechnicians] = useState<Technician[]>([]);

  const loadAllData = useCallback(async () => {
    try {
      const [authRes, overviewRes, assetsRes, ticketsRes, maintRes, licRes, masterRes] = await Promise.all([
        apiRequest<AuthStatus>('/api/auth/status'),
        apiRequest<OverviewData>('/api/overview'),
        apiRequest<{ assets: AssetRecord[] }>('/api/assets'),
        apiRequest<{ tickets: TicketRecord[] }>('/api/tickets'),
        apiRequest<{ records: MaintenanceRecord[] }>('/api/maintenance'),
        apiRequest<{ licenses: SoftwareLicense[]; assignments: SoftwareAssignment[] }>('/api/licenses'),
        apiRequest<{
          departments: Department[];
          employees: Employee[];
          categories: AssetCategory[];
          technicians: Technician[];
        }>('/api/master'),
      ]);

      setAuthStatus(authRes);
      if (authRes.principal) {
        setPrincipal(authRes.principal);
      }
      setOverview(overviewRes);
      setAssets(assetsRes.assets);
      setTickets(ticketsRes.tickets);
      setMaintenance(maintRes.records);
      setLicenses(licRes.licenses);
      setSoftwareAssignments(licRes.assignments);
      setDepartments(masterRes.departments);
      setEmployees(masterRes.employees);
      setCategories(masterRes.categories);
      setTechnicians(masterRes.technicians);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAllData();
  }, [loadAllData]);

  function handleSignOut() {
    setAuthToken(null);
    setPrincipal(null);
  }

  function handleOverviewNavigate(tab: 'assets' | 'tickets' | 'software' | 'reports' | 'java', filterStatus?: string) {
    if (tab === 'assets' && filterStatus) {
      setAssetStatusFilter(filterStatus);
    }
    setActiveTab(tab);
  }

  const activeNav = ALL_NAV_ITEMS.find((item) => item.id === activeTab)!;
  const openTicketCount = tickets.filter((t) => t.status === 'Open' || t.status === 'In Progress').length;

  return (
    <div className="flex min-h-screen bg-[#F4F6FA] text-slate-900">
      {/* Desktop Deep-Navy Command Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-800 bg-slate-950 text-slate-200 lg:flex">
        <div className="flex h-16 items-center gap-3 border-b border-slate-800/80 px-5">
          <BrandEmblem />
          <span className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap">
            TechBridge ITOps
          </span>
        </div>

        <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-5" aria-label="Workspace navigation">
          {NAV_GROUPS.map((group) => (
            <div key={group.heading}>
              <div className="px-3 pb-2 text-xs font-medium text-slate-400">{group.heading}</div>
              <div className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        if (item.id === 'assets') setAssetStatusFilter('ALL');
                        setActiveTab(item.id);
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors duration-150 ${
                        isActive
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{item.label}</span>
                      </span>
                      {item.id === 'tickets' && openTicketCount > 0 && (
                        <span
                          className={`font-mono text-[11px] tabular-nums ${
                            isActive ? 'text-blue-100' : 'text-slate-400'
                          }`}
                        >
                          {openTicketCount}
                        </span>
                      )}
                      {item.id === 'assets' && assets.length > 0 && (
                        <span
                          className={`font-mono text-[11px] tabular-nums ${
                            isActive ? 'text-blue-100' : 'text-slate-400'
                          }`}
                        >
                          {assets.length}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t border-slate-800/80 p-4">
          {principal ? (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-2.5">
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold text-white">{principal.username}</div>
                <div className="font-mono text-[11px] text-slate-400">{principal.role}</div>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                title="Sign out"
                aria-label="Sign out"
                className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowAuthModal(true)}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2.5 text-xs font-medium text-slate-100 hover:bg-slate-800 whitespace-nowrap transition-colors"
            >
              <Lock className="h-3.5 w-3.5 text-blue-400" />
              <span>{!authStatus.adminClaimed && !authStatus.envPasscodeActive ? 'Claim Admin Access' : 'Sign In'}</span>
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]" onClick={() => setMobileNavOpen(false)} />
          <aside className="relative flex w-64 flex-col bg-slate-950 text-slate-200 shadow-xl">
            <div className="flex h-14 items-center justify-between border-b border-slate-800 px-4">
              <div className="flex items-center gap-2.5">
                <BrandEmblem />
                <span className="font-display text-sm font-bold text-white">TechBridge ITOps</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="rounded p-1 text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 p-3">
              {ALL_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium ${
                      activeTab === item.id ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-900'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Workspace Bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200/90 bg-white/95 px-4 backdrop-blur-xs sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="hidden text-slate-400 sm:inline whitespace-nowrap">IT Operations</span>
              <span className="hidden text-slate-300 sm:inline">/</span>
              <h1 className="truncate font-display text-base font-semibold text-slate-900">
                {activeNav.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {principal ? (
              <span className="hidden items-center gap-1.5 text-xs font-medium text-slate-600 sm:inline-flex whitespace-nowrap">
                <ShieldCheck className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                <span>{principal.username} · {principal.role}</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setShowAuthModal(true)}
                className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 transition-colors"
              >
                {!authStatus.adminClaimed && !authStatus.envPasscodeActive ? 'Claim Admin Access' : 'Sign In'}
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (!principal) {
                  setShowAuthModal(true);
                  return;
                }
                setActiveTab('assets');
                setOpenAssetCreate(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white shadow-xs hover:bg-blue-800 whitespace-nowrap shrink-0 transition-colors"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Register Asset</span>
            </button>
          </div>
        </header>

        {/* Viewport Body */}
        <main className="mx-auto w-full max-w-[1380px] flex-1 p-4 sm:p-8">
          <motion.div
            key={activeTab}
            initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          >
            {activeTab === 'overview' && (
              <OverviewView data={overview} loading={loading} onNavigate={handleOverviewNavigate} />
            )}

            {activeTab === 'assets' && (
              <AssetsView
                assets={assets}
                categories={categories}
                employees={employees}
                technicians={technicians}
                principal={principal}
                initialStatusFilter={assetStatusFilter}
                openCreateRequested={openAssetCreate}
                onConsumeCreateRequest={() => setOpenAssetCreate(false)}
                onRefresh={loadAllData}
                onRequireAuth={() => setShowAuthModal(true)}
              />
            )}

            {activeTab === 'tickets' && (
              <TicketsView
                tickets={tickets}
                employees={employees}
                categories={categories}
                assets={assets}
                technicians={technicians}
                principal={principal}
                onRefresh={loadAllData}
                onRequireAuth={() => setShowAuthModal(true)}
              />
            )}

            {activeTab === 'software' && (
              <SoftwareView
                licenses={licenses}
                assignments={softwareAssignments}
                employees={employees}
                assets={assets}
                principal={principal}
                onRefresh={loadAllData}
                onRequireAuth={() => setShowAuthModal(true)}
              />
            )}

            {activeTab === 'directory' && (
              <DirectoryView
                departments={departments}
                employees={employees}
                principal={principal}
                onRefresh={loadAllData}
                onRequireAuth={() => setShowAuthModal(true)}
              />
            )}

            {activeTab === 'reports' && (
              <ReportsView
                overview={overview}
                assets={assets}
                tickets={tickets}
                maintenance={maintenance}
                licenses={licenses}
              />
            )}

            {activeTab === 'java' && <JavaArchitectureView />}
          </motion.div>
        </main>
      </div>

      {showAuthModal && (
        <AuthModal
          authStatus={authStatus}
          onClose={() => setShowAuthModal(false)}
          onAuthenticated={(p) => {
            setPrincipal(p);
            loadAllData();
          }}
        />
      )}
    </div>
  );
}
