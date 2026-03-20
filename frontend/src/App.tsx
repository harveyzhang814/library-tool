import { Routes, Route, NavLink } from 'react-router-dom'
import Library from './pages/Library.tsx'
import BookDetail from './pages/BookDetail.tsx'
import Lists from './pages/Lists.tsx'
import ListDetail from './pages/ListDetail.tsx'
import Tags from './pages/Tags.tsx'

export default function App() {
  return (
    <div className="min-h-screen bg-[var(--bg)]">
      <nav className="sticky top-0 z-20 border-b border-[var(--line)] bg-[color:var(--bg)]/95 backdrop-blur-sm">
        <div className="max-w-[1320px] mx-auto px-5 md:px-8 flex items-center gap-8 h-16">
          <span style={{ fontFamily: 'Syne, sans-serif' }} className="text-xl font-bold tracking-tight text-[var(--ink)]">
            Librarian
          </span>
          <NavLink to="/" end className={({ isActive }) => isActive ? 'text-[var(--ink)] font-semibold border-b-2 border-[var(--ink)] pb-1' : 'text-[var(--muted)] hover:text-[var(--ink)] pb-1 border-b-2 border-transparent transition-colors'}>
            书库
          </NavLink>
          <NavLink to="/lists" className={({ isActive }) => isActive ? 'text-[var(--ink)] font-semibold border-b-2 border-[var(--ink)] pb-1' : 'text-[var(--muted)] hover:text-[var(--ink)] pb-1 border-b-2 border-transparent transition-colors'}>
            书单
          </NavLink>
          <NavLink to="/tags" className={({ isActive }) => isActive ? 'text-[var(--ink)] font-semibold border-b-2 border-[var(--ink)] pb-1' : 'text-[var(--muted)] hover:text-[var(--ink)] pb-1 border-b-2 border-transparent transition-colors'}>
            标签
          </NavLink>
        </div>
      </nav>

      <main className="swiss-page">
        <Routes>
          <Route path="/" element={<Library />} />
          <Route path="/books/:id" element={<BookDetail />} />
          <Route path="/lists" element={<Lists />} />
          <Route path="/lists/:id" element={<ListDetail />} />
          <Route path="/tags" element={<Tags />} />
        </Routes>
      </main>
    </div>
  )
}
