import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import './index.css';
import { I18nProvider } from './i18n';
import { AuthProvider } from './lib/google';
import HomePage from './pages/HomePage';

const LibraryPage = lazy(() => import('./pages/LibraryPage'));
const ViewerPage = lazy(() => import('./viewer/ViewerPage'));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <I18nProvider>
      <AuthProvider>
        <BrowserRouter>
          <Suspense fallback={<p className="p-6">…</p>}>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/biblioteca" element={<LibraryPage />} />
              <Route path="/ver" element={<ViewerPage />} />
              <Route path="*" element={<HomePage />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </I18nProvider>
  </StrictMode>,
);
