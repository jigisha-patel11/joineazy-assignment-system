import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './lib/auth';
import Layout from './components/Layout';
import { PageLoader } from './components/ui';
import Login from './pages/Login';
import Register from './pages/Register';
import StudentDashboard from './pages/student/Dashboard';
import StudentCourse from './pages/student/Course';
import StudentGroup from './pages/student/Group';
import ProfessorDashboard from './pages/professor/Dashboard';
import ProfessorCourse from './pages/professor/Course';
import AssignmentForm from './pages/professor/AssignmentForm';
import Tracking from './pages/professor/Tracking';

const home = (u) => (u.role === 'professor' ? '/professor' : '/app');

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
        <Route index element={<StudentDashboard />} />
        <Route path="courses/:id" element={<StudentCourse />} />
        <Route path="group" element={<StudentGroup />} />
      </Route>

      <Route path="/professor" element={<Guard role="professor"><Layout /></Guard>}>
        <Route index element={<ProfessorDashboard />} />
        <Route path="courses/:id" element={<ProfessorCourse />} />
        <Route path="assignments/new" element={<AssignmentForm />} />
        <Route path="assignments/:id/edit" element={<AssignmentForm />} />
        <Route path="assignments/:id" element={<Tracking />} />
      </Route>

      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}
