import { Navigate, Route, Routes } from "react-router-dom";
import TopNav from "./components/TopNav";
import MobileBankPage from "./pages/MobileBankPage";
import DashboardPage from "./pages/DashboardPage";

export default function App() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <TopNav />
      <main>
        <Routes>
          <Route path="/" element={<Navigate to="/mobile" replace />} />
          <Route path="/mobile" element={<MobileBankPage />} />
          <Route path="/dashboard" element={<DashboardPage />} />
        </Routes>
      </main>
    </div>
  );
}
