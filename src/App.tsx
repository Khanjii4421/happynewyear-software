import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { EmployeePortal } from './pages/EmployeePortal';
import { MessageWallPage } from './pages/MessageWallPage';
import { AdminLogin } from './pages/AdminLogin';
import { AdminDashboard } from './pages/AdminDashboard';

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/surprise/:token" element={<EmployeePortal />} />
        <Route path="/messages" element={<MessageWallPage />} />
        <Route path="/wall" element={<Navigate to="/messages" replace />} />
        <Route path="/admin/login" element={<AdminLogin />} />
        <Route path="/admin" element={<AdminDashboard />} />
        <Route path="*" element={<Navigate to="/messages" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
