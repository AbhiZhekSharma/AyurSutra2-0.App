import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { lazy, Suspense } from 'react';
import Index from "./pages/Index";
import NotFound from "./pages/NotFound";
const AccountLink = lazy(() => import('./pages/AccountLink'));
const Portal = lazy(() => import('./pages/Portal'));

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <Suspense fallback={<main className="min-h-screen grid place-items-center" role="status">Loading AyurSutra…</main>}><Routes>
          <Route path="/" element={<Index />} />
          <Route path="/account/reset" element={<AccountLink key="reset" purpose="reset" />} />
          <Route path="/account/verify" element={<AccountLink key="verify" purpose="verify" />} />
          <Route path="/portal" element={<Portal />} />
          {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
          <Route path="*" element={<NotFound />} />
        </Routes></Suspense>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
