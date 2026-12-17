import { Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './contexts/AuthContext'
import { DepartmentProvider } from './contexts/DepartmentContext'
import { EquipmentDisplayProvider } from './contexts/EquipmentDisplayContext'
import Layout from './components/Layout'
import LoginPage from './pages/Login/LoginPage'
import DashboardPage from './pages/Dashboard/DashboardPage'
import EquipmentPage from './pages/Equipment/EquipmentPage'
import InspectionListPage from './pages/Inspection/InspectionListPage'
import InspectionFormPage from './pages/Inspection/InspectionFormPage'
import StickerPage from './pages/Sticker/StickerPage'
import ManageAccountPage from './pages/Account/ManageAccountPage'
import EquipmentTypesPage from './pages/Admin/EquipmentTypesPage'

const PrivateRoute = ({ children, roles }) => {
  const { user, loading } = useAuth()
  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600" />
      </div>
    )
  }
  if (!user) return <Navigate to="/login" replace />
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />
  return children
}

function AppRoutes() {
  const { user } = useAuth()
  return (
    <Routes>
      <Route path="/login" element={!user ? <LoginPage /> : <Navigate to="/" replace />} />
      <Route path="/" element={<PrivateRoute><Layout /></PrivateRoute>}>
        <Route index element={<DashboardPage />} />
        <Route path="inspection" element={<InspectionListPage />} />
        <Route path="inspection/new/:equipmentId" element={<InspectionFormPage />} />
        <Route path="equipment" element={<EquipmentPage />} />
        <Route path="sticker" element={<StickerPage />} />
        <Route path="account" element={<ManageAccountPage />} />
        <Route
          path="equipment-types"
          element={
            <PrivateRoute roles={['admin']}>
              <EquipmentTypesPage />
            </PrivateRoute>
          }
        />
        <Route path="users" element={<Navigate to="/account" replace />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <DepartmentProvider>
        <EquipmentDisplayProvider>
          <AppRoutes />
        </EquipmentDisplayProvider>
      </DepartmentProvider>
    </AuthProvider>
  )
}
