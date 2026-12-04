import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import './index.css';
import { I18nProvider } from './i18n';
import { UpdateToast, registerServiceWorker } from './components/Pwa';
import HomePage from './pages/HomePage';

registerServiceWorker();

const LibraryPage = lazy(() => import('./pages/LibraryPage'));
const ViewerPage = lazy(() => import('./viewer/ViewerPage'));
const ClassPage = lazy(() => import('./pages/ClassPage'));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <I18nProvider>
      <BrowserRouter>
        <Suspense fallback={<p className="p-6">…</p>}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/biblioteca" element={<LibraryPage />} />
            <Route path="/ver" element={<ViewerPage />} />
            <Route path="/clase" element={<ClassPage />} />
            <Route path="*" element={<HomePage />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
      <UpdateToast />
    </I18nProvider>
  </StrictMode>,
);
