import AuthGate from './AuthGate';
import StatusPanel from './StatusPanel';
import UpdateCard from './UpdateCard';
import { useAuth } from '../lib/auth';

function Dashboard() {
  const { logout } = useAuth();

  return (
    <div className="flex min-h-screen w-full flex-col bg-slate-950 p-4 text-slate-100 sm:p-6 lg:p-8">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-xl font-semibold">rem1706Bot</h1>
        <button onClick={logout} className="text-sm text-slate-400 transition hover:text-slate-200">
          Sign out
        </button>
      </div>
      <div className="grid w-full flex-1 auto-rows-fr grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-4">
        <StatusPanel />
        <UpdateCard />
      </div>
    </div>
  );
}

export default function App() {
  return (
    <AuthGate>
      <Dashboard />
    </AuthGate>
  );
}
