import type { ComponentType } from 'react'
import ChatDock from './components/ChatDock'
import Footer from './components/Footer'
import Navbar from './components/Navbar'
import RequireAuth from './components/RequireAuth'
import Toaster from './components/Toaster'
import { useAuth } from './hooks/useAuth'
import { useEditProjectId, useIsNewProject, useProjectId, useRoute, type Route } from './hooks/useRoute'
import { ADMIN_PERMISSIONS } from './services/adminTabs'
import AccountPage from './pages/AccountPage'
import AdminPage from './pages/AdminPage'
import ChangePasswordPage from './pages/ChangePasswordPage'
import ContactPage from './pages/ContactPage'
import HomePage from './pages/HomePage'
import LoginPage from './pages/LoginPage'
import MapPage from './pages/MapPage'
import ProjectDetailPage from './pages/ProjectDetailPage'
import ProjectEditPage from './pages/ProjectEditPage'
import ProjectFormPage from './pages/ProjectFormPage'
import ProjectsPage from './pages/ProjectsPage'

const PAGES: Record<Exclude<Route, 'login'>, ComponentType> = {
  inicio: HomePage,
  mapa: MapPage,
  proyectos: ProjectsPage,
  contacto: ContactPage,
  cuenta: AccountPage,
  admin: () => (
    <RequireAuth permission={ADMIN_PERMISSIONS}>
      <AdminPage />
    </RequireAuth>
  ),
}

export default function App() {
  const route = useRoute()
  const projectId = useProjectId()
  const newProject = useIsNewProject()
  const editId = useEditProjectId()
  const { mustChangePassword } = useAuth()
  // An account an admin created gets nothing else until it has its own password.
  if (mustChangePassword) return <ChangePasswordPage />
  // The login is a standalone screen: no navbar or footer.
  if (route === 'login') return <LoginPage />
  const Page = PAGES[route]

  return (
    <div className="flex min-h-screen flex-col bg-linear-to-b from-stone-50 to-stone-100">
      <Navbar current={route} />
      <main className="flex-1">
        {newProject ? (
          <RequireAuth permission="projects.create">
            <ProjectFormPage />
          </RequireAuth>
        ) : editId ? (
          <RequireAuth permission={['projects.update_any', 'projects.update_own']}>
            <ProjectEditPage key={editId} id={editId} />
          </RequireAuth>
        ) : projectId ? (
          <ProjectDetailPage key={projectId} id={projectId} />
        ) : (
          <Page />
        )}
      </main>
      {/* The map takes the screen: no footer. */}
      {route !== 'mapa' && <Footer variant={route === 'inicio' ? 'home' : 'card'} />}
      <ChatDock />
      <Toaster />
    </div>
  )
}
