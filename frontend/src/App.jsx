import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './lib/auth';
import Layout from './components/Layout';
import { PageLoader } from './components/ui';
import Login from './pages/Login';
import Register from './pages/Register';
import StudentAssignments from './pages/student/Assignments';
import StudentGroup from './pages/student/Group';
import AdminOverview from './pages/admin/Overview';
import AdminAssignments from './pages/admin/Assignments';
import AssignmentForm from './pages/admin/AssignmentForm';
import Tracking from './pages/admin/Tracking';
import AdminGroups from './pages/admin/Groups';

const home = (u) => (u.role === 'admin' ? '/admin' : '/app');

function Guard({ role, children }) {
  const { user, loading } = useAuth();
  if (loading) return <PageLoader />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== role) return <Navigate to={home(user)} replace />;
  return children;
}

function Public({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <PageLoader />;
  return user ? <Navigate to={home(user)} replace /> : children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Public><Login /></Public>} />
      <Route path="/register" element={<Public><Register /></Public>} />

      <Route path="/app" element={<Guard role="student"><Layout /></Guard>}>
        <Route index element={<StudentAssignments />} />
        <Route path="group" element={<StudentGroup />} />
      </Route>

      <Route path="/admin" element={<Guard role="admin"><Layout /></Guard>}>
        <Route index element={<AdminOverview />} />
        <Route path="assignments" element={<AdminAssignments />} />
        <Route path="assignments/new" element={<AssignmentForm />} />
        <Route path="assignments/:id/edit" element={<AssignmentForm />} />
        <Route path="assignments/:id" element={<Tracking />} />
        <Route path="groups" element={<AdminGroups />} />
      </Route>

      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}
