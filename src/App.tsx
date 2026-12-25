import { QueryProvider } from '@/app/QueryProvider';
import { ThemeProvider } from '@/app/ThemeProvider';
import { AppRouter } from '@/app/AppRouter';
import { ErrorBoundary } from '@/components/common/ErrorBoundary';
import { Toaster } from 'sonner';
import { ConfirmHost } from '@/components/common/ConfirmDialog';

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <QueryProvider>
          <AppRouter />
          <Toaster position="top-right" richColors closeButton duration={4000} toastOptions={{ className: 'rounded-xl' }} />
          <ConfirmHost />
        </QueryProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
