import { lazy, Suspense } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './contexts/AuthContext'
import { DepartmentProvider } from './contexts/DepartmentContext'
import { EquipmentDisplayProvider } from './contexts/EquipmentDisplayContext'
import { BrandingProvider } from './contexts/BrandingContext'
import { CustomizationProvider } from './contexts/CustomizationContext'
import Layout from './components/Layout'
import AzureSqlWakeBanner from './components/AzureSqlWakeBanner'

const LoginPage = lazy(() => import('./pages/Login/LoginPage'))
const DashboardPage = lazy(() => import('./pages/Dashboard/DashboardPage'))
const EquipmentPage = lazy(() => import('./pages/Equipment/EquipmentPage'))
const InspectionListPage = lazy(() => import('./pages/Inspection/InspectionListPage'))
const InspectionFormPage = lazy(() => import('./pages/Inspection/InspectionFormPage'))
const StickerPage = lazy(() => import('./pages/Sticker/StickerPage'))
const ManageAccountPage = lazy(() => import('./pages/Account/ManageAccountPage'))
const EquipmentTypesPage = lazy(() => import('./pages/Admin/EquipmentTypesPage'))
const AdminStudioPage = lazy(() => import('./pages/Admin/AdminStudioPage'))

function PageFallback() {
  return (
    <div className="flex items-center justify-center min-h-[55vh]">
      <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600" />
    </div>
  )
}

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
    <Suspense fallback={<PageFallback />}>
      <Routes>
        <Route path="/login" element={!user ? <LoginPage /> : <Navigate to="/" replace />} />
        <Route path="/" element={<PrivateRoute><Layout /></PrivateRoute>}>
          <Route index element={<DashboardPage />} />
          <Route path="inspection" element={<InspectionListPage />} />
          <Route
            path="inspection/new/:equipmentId"
            element={
              <PrivateRoute roles={['admin', 'she', 'representative', 'inspector']}>
                <InspectionFormPage />
              </PrivateRoute>
            }
          />
          <Route path="equipment" element={<EquipmentPage />} />
          <Route
            path="sticker"
            element={
              <PrivateRoute roles={['admin', 'she', 'representative', 'inspector']}>
                <StickerPage />
              </PrivateRoute>
            }
          />
          <Route
            path="account"
            element={
              <PrivateRoute roles={['admin', 'she', 'representative', 'inspector']}>
                <ManageAccountPage />
              </PrivateRoute>
            }
          />
          <Route
            path="equipment-types"
            element={
              <PrivateRoute roles={['admin']}>
                <EquipmentTypesPage />
              </PrivateRoute>
            }
          />
          <Route
            path="admin-studio"
            element={
              <PrivateRoute roles={['admin']}>
                <AdminStudioPage />
              </PrivateRoute>
            }
          />
          <Route path="users" element={<Navigate to="/account" replace />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
}

export default function App() {
  return (
    <BrandingProvider>
      <AzureSqlWakeBanner />
      <AuthProvider>
        <CustomizationProvider>
          <DepartmentProvider>
            <EquipmentDisplayProvider>
              <AppRoutes />
            </EquipmentDisplayProvider>
          </DepartmentProvider>
        </CustomizationProvider>
      </AuthProvider>
    </BrandingProvider>
  )
}
